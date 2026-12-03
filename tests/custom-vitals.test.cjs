const assert = require('node:assert/strict');
const { test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { Database } = require('@nozbe/watermelondb');
const Loki = require('@nozbe/watermelondb/adapters/lokijs').default;
const { LokiMemoryAdapter } = require('lokijs');
require('@nozbe/watermelondb/utils/common/logger').default.silence();
const { loadTypescript, createTypescriptLoader } = require('./load-typescript.cjs');

const {
  CUSTOM_VITAL_NAME_MAX,
  CUSTOM_VITAL_UNIT_MAX,
  buildVitalFilterKey,
  cleanCustomVitalText,
  formatCustomVitalSelectorLabel,
  isFiniteVitalNumberInput,
  isPredefinedVitalName,
  normalizeCustomVitalName,
  parseVitalNumberInput,
  sanitizeSelectedVitalFilters,
  validateCustomVitalInput,
} = loadTypescript('src/domain/customVitals.ts');

const { buildLogbookFeed, formatVitalValueWithUnit } = loadTypescript('src/domain/logbook.ts');
const { selectLatestVitalSignsByType } = loadTypescript('src/domain/caregiverHome.ts');
const { averageVitals } = loadTypescript('src/domain/weeklyReport.ts');
const { buildWeeklyReportHtml } = loadTypescript('src/domain/weeklyReportPdf.ts');
const { schema } = loadTypescript('src/database/schema.ts');
const migrationsModule = loadTypescript('src/database/migrations.ts');
const models = loadTypescript('src/database/models/index.ts');
const { ApiError } = loadTypescript('src/api/errors.ts');
const { countPendingChanges } = loadTypescript('src/database/pendingChanges.ts');

test('customVitals normalization and predefined collision detection across es/ca/en', () => {
  assert.equal(cleanCustomVitalText('  Diuresis   nocturna  '), 'Diuresis nocturna');
  assert.equal(normalizeCustomVitalName('  Saturación   O₂ '), 'saturacion o2');

  for (const reserved of [
    'Tensión arterial',
    'Presión arterial',
    'Blood pressure',
    'Saturación O₂',
    'Pulso',
    'Frecuencia cardíaca',
    'Freqüència cardíaca',
    'Glucosa',
    'Glucose',
    'Temperatura',
    'Temperature',
    'Peso',
    'Pes',
    'Weight',
  ]) {
    assert.equal(isPredefinedVitalName(reserved), true, `${reserved} must be reserved`);
  }

  assert.equal(isPredefinedVitalName('Diuresis'), false);
  assert.equal(isPredefinedVitalName('Dolor EVA'), false);
});

test('validateCustomVitalInput enforces mandatory name, uniqueness per elderly and optional unit', () => {
  const existing = [{ name: 'Diuresis' }, { name: 'Perímetro abdominal' }];

  assert.deepEqual(validateCustomVitalInput({ name: '   ', unit: 'ml' }, existing), {
    ok: false,
    field: 'name',
    code: 'NAME_REQUIRED',
  });

  assert.deepEqual(
    validateCustomVitalInput({ name: 'a'.repeat(CUSTOM_VITAL_NAME_MAX + 1), unit: 'ml' }, existing),
    {
      ok: false,
      field: 'name',
      code: 'NAME_TOO_LONG',
    },
  );

  assert.deepEqual(validateCustomVitalInput({ name: '  diuresis ', unit: 'ml' }, existing), {
    ok: false,
    field: 'name',
    code: 'NAME_DUPLICATE',
  });

  assert.deepEqual(
    validateCustomVitalInput({ name: 'Perimetro   abdominal', unit: 'cm' }, existing),
    {
      ok: false,
      field: 'name',
      code: 'NAME_DUPLICATE',
    },
  );

  assert.deepEqual(validateCustomVitalInput({ name: '  Glucosa ', unit: 'mg/dL' }, existing), {
    ok: false,
    field: 'name',
    code: 'NAME_DUPLICATE',
  });

  for (const weightName of ['Peso', 'Pes', 'Weight', '  peso ']) {
    assert.deepEqual(validateCustomVitalInput({ name: weightName, unit: 'kg' }, existing), {
      ok: false,
      field: 'name',
      code: 'NAME_DUPLICATE',
    });
  }

  assert.deepEqual(
    validateCustomVitalInput(
      { name: 'Dolor EVA', unit: 'u'.repeat(CUSTOM_VITAL_UNIT_MAX + 1) },
      existing,
    ),
    {
      ok: false,
      field: 'unit',
      code: 'UNIT_TOO_LONG',
    },
  );

  // Same name is allowed when validating against a different elderly (empty list)
  assert.deepEqual(validateCustomVitalInput({ name: '  Diuresis ', unit: '' }, []), {
    ok: true,
    name: 'Diuresis',
    unit: '',
  });

  assert.deepEqual(validateCustomVitalInput({ name: '  Dolor  EVA ', unit: '  puntos ' }, existing), {
    ok: true,
    name: 'Dolor EVA',
    unit: 'puntos',
  });
});

test('number parsing and formatting helpers handle unitless and decimal values safely', () => {
  assert.equal(isFiniteVitalNumberInput('36,5'), true);
  assert.equal(parseVitalNumberInput(' 36,5 '), 36.5);
  assert.equal(isFiniteVitalNumberInput('12abc'), false);
  assert.equal(isFiniteVitalNumberInput('   '), false);
  assert.equal(parseVitalNumberInput('NaN'), null);

  assert.equal(formatVitalValueWithUnit('7', ''), '7');
  assert.equal(formatVitalValueWithUnit('350', 'ml'), '350 ml');
  assert.equal(formatCustomVitalSelectorLabel('Dolor EVA', ''), 'Dolor EVA');
  assert.equal(formatCustomVitalSelectorLabel('Diuresis', 'ml'), 'Diuresis (ml)');
  assert.equal(buildVitalFilterKey('CUSTOM', 'c-1'), 'CUSTOM:c-1');
  assert.equal(buildVitalFilterKey('GLUCOSE', null), 'GLUCOSE');
});

test('sanitizeSelectedVitalFilters drops custom vital IDs from another elderly so new elderly vitals stay visible', () => {
  const elderlyACustomKey = buildVitalFilterKey('CUSTOM', 'custom-elderly-a');
  const elderlyBCustomId = 'custom-elderly-b';
  const elderlyBCustomKey = buildVitalFilterKey('CUSTOM', elderlyBCustomId);

  // Switching from elderly A (with a custom filter active) to elderly B drops the foreign ID
  const afterSwitchToB = sanitizeSelectedVitalFilters([elderlyACustomKey], [elderlyBCustomId]);
  assert.deepEqual(afterSwitchToB, []);

  // Predefined keys and valid custom keys for the active elderly are preserved
  assert.deepEqual(
    sanitizeSelectedVitalFilters(['GLUCOSE', elderlyACustomKey, elderlyBCustomKey], [elderlyBCustomId]),
    ['GLUCOSE', elderlyBCustomKey],
  );

  // Feed for elderly B shows B's readings once stale A filter is stripped
  const elderlyBVitals = [
    {
      id: 'vb1',
      type: 'CUSTOM',
      label: 'Diuresis',
      valueDisplay: '200',
      unit: 'ml',
      userName: 'Carlos',
      time: '10:00',
      measuredAt: new Date(2026, 10, 26, 10, 0),
      customVitalTypeId: elderlyBCustomId,
      isCustom: true,
    },
  ];
  const visibleFeed = buildLogbookFeed({
    activeTab: 'VITALS',
    dayVitalSigns: elderlyBVitals,
    dayIncidents: [],
    dayTurnovers: [],
    selectedVitalTypes: afterSwitchToB,
  });
  assert.deepEqual(
    visibleFeed.map((item) => item.id),
    ['vital-vb1'],
  );
});

test('schema v17 defines custom_vital_types and vital_signs custom columns without sync table reset', () => {
  const migrations = migrationsModule.default;
  assert.ok(schema.version >= 17);
  assert.equal(migrations.maxVersion, schema.version);
  assert.ok(schema.tables.custom_vital_types);
  assert.ok(schema.tables.vital_signs.columns.custom_vital_type_id);
  assert.ok(schema.tables.vital_signs.columns.custom_name);
  assert.match(
    migrationsModule.CUSTOM_VITAL_TYPES_V17_IF_NOT_EXISTS_SQL,
    /create table if not exists "custom_vital_types"/,
  );

  // Idempotent SQL for custom_vital_types keeps v11 -> maxVersion migration.tables empty.
  const getSyncChanges = require('@nozbe/watermelondb/Schema/migrations/getSyncChanges').default;
  assert.deepEqual(getSyncChanges(migrations, 11, migrations.maxVersion).tables, []);
});

test('logbook feed and home latest vitals keep distinct custom vital signs separate', () => {
  const dayVitals = [
    {
      id: 'v1',
      type: 'CUSTOM',
      label: 'Diuresis',
      valueDisplay: '350',
      unit: 'ml',
      userName: 'Carlos',
      time: '09:00',
      measuredAt: new Date(2026, 10, 26, 9, 0),
      customVitalTypeId: 'custom-diuresis',
      isCustom: true,
    },
    {
      id: 'v2',
      type: 'CUSTOM',
      label: 'Dolor EVA',
      valueDisplay: '4',
      unit: '',
      userName: 'Carlos',
      time: '10:00',
      measuredAt: new Date(2026, 10, 26, 10, 0),
      customVitalTypeId: 'custom-dolor',
      isCustom: true,
    },
    {
      id: 'v3',
      type: 'GLUCOSE',
      label: 'Glucosa',
      valueDisplay: '105',
      unit: 'mg/dL',
      userName: 'Carlos',
      time: '11:00',
      measuredAt: new Date(2026, 10, 26, 11, 0),
    },
  ];

  const filteredCustom = buildLogbookFeed({
    activeTab: 'VITALS',
    dayVitalSigns: dayVitals,
    dayIncidents: [],
    dayTurnovers: [],
    selectedVitalTypes: [buildVitalFilterKey('CUSTOM', 'custom-dolor')],
  });
  assert.deepEqual(
    filteredCustom.map((item) => item.id),
    ['vital-v2'],
  );

  const latest = selectLatestVitalSignsByType('e1', [
    {
      id: 'old-diuresis',
      elderlyId: 'e1',
      type: 'CUSTOM',
      customVitalTypeId: 'custom-diuresis',
      customName: 'Diuresis',
      measuredAt: 1000,
    },
    {
      id: 'new-diuresis',
      elderlyId: 'e1',
      type: 'CUSTOM',
      customVitalTypeId: 'custom-diuresis',
      customName: 'Diuresis',
      measuredAt: 3000,
    },
    {
      id: 'dolor',
      elderlyId: 'e1',
      type: 'CUSTOM',
      customVitalTypeId: 'custom-dolor',
      customName: 'Dolor EVA',
      measuredAt: 2000,
    },
    {
      id: 'temp',
      elderlyId: 'e1',
      type: 'TEMPERATURE',
      measuredAt: 4000,
    },
  ]);

  assert.deepEqual(
    latest.map((item) => item.id),
    ['temp', 'new-diuresis', 'dolor'],
  );
});

test('weekly report averages and PDF escape and separate distinct custom vitals', () => {
  const averages = averageVitals([
    {
      type: 'CUSTOM',
      unit: 'ml',
      primary: 300,
      secondary: null,
      customVitalTypeId: 'c1',
      customName: 'Diuresis <1>',
    },
    {
      type: 'CUSTOM',
      unit: 'ml',
      primary: 400,
      secondary: null,
      customVitalTypeId: 'c1',
      customName: 'Diuresis <1>',
    },
    {
      type: 'CUSTOM',
      unit: '',
      primary: 3,
      secondary: null,
      customVitalTypeId: 'c2',
      customName: 'Dolor EVA',
    },
  ]);

  assert.equal(averages.length, 2);
  assert.equal(averages[0].primary, 350);
  assert.equal(averages[1].primary, 3);

  const html = buildWeeklyReportHtml({
    report: {
      range: { from: '2026-10-26', to: '2026-11-01' },
      tasks: { scheduled: 0, completed: 0, skipped: 0, unrecorded: 0, percent: null },
      medication: { scheduled: 0, administered: 0, percent: null, notAdministered: [] },
      vitals: averages,
      incidents: [],
      summary: ['Sin incidencias registradas.'],
      hasData: true,
    },
    elderlyName: 'Carmen López',
    rangeLabel: '26 oct – 1 nov',
    generatedAt: Date.UTC(2026, 10, 2, 9, 30),
    logoDataUri: null,
    labels: {
      severity: { LOW: { label: 'Leve', color: '#000', background: '#eee' } },
      incidentType: {},
      vitalType: {},
      doseStatus: {},
    },
  });

  assert.match(html, /Diuresis &lt;1&gt;/);
  assert.match(html, /350 ml/);
  assert.match(html, /Dolor EVA/);
  assert.doesNotMatch(html, />3 </);
});

const EMPTY_TABLE = { created: [], updated: [], deleted: [] };

function withRegisteredScopedTables(endpoints) {
  return {
    ...endpoints,
    pullSync: async (lastPulledAt, signal) => {
      const response = await endpoints.pullSync(lastPulledAt, signal);
      const changes = { ...response.changes };
      for (const table of ['care_shifts', 'time_entries', 'visits', 'pantry_items']) {
        if (!Object.prototype.hasOwnProperty.call(changes, table)) {
          changes[table] = EMPTY_TABLE;
        }
      }
      return { ...response, changes };
    },
  };
}

function syncFixture(endpoints) {
  const database = new Database({
    adapter: new Loki({
      schema,
      migrations: migrationsModule.default,
      useWebWorker: false,
      useIncrementalIndexedDB: false,
      _testLokiAdapter: new LokiMemoryAdapter(),
      extraLokiOptions: { autosave: false },
    }),
    modelClasses: Object.values(models),
  });
  const load = createTypescriptLoader({
    './index': { database },
    '@/api/endpoints/sync': withRegisteredScopedTables(endpoints),
    '@/api/errors': { ApiError, isApiError: (e) => e instanceof ApiError },
  });
  return { database, sync: load('src/database/sync.ts').syncDatabase };
}

test('offline custom_vital_types and vital_signs sync cleanly and remap duplicate 409 IDs', async () => {
  const elderlyId = randomUUID();
  const caregiverId = randomUUID();
  const provisionalTypeId = randomUUID();
  const canonicalTypeId = randomUUID();
  const vitalId = randomUUID();

  let pushAttempt = 0;
  const pushedPayloads = [];

  const f = syncFixture({
    pullSync: async () => ({ changes: {}, timestamp: Date.now() }),
    pushSync: async (payload) => {
      pushAttempt += 1;
      pushedPayloads.push(payload);
      if (pushAttempt === 1) {
        throw new ApiError('Conflicto', {
          status: 409,
          details: {
            conflicts: [
              {
                table: 'custom_vital_types',
                id: provisionalTypeId,
                deleted: false,
                reason: 'CUSTOM_VITAL_ALREADY_EXISTS',
                canonical: {
                  id: canonicalTypeId,
                  elderly_id: elderlyId,
                  caregiver_id: randomUUID(),
                  name: 'Diuresis',
                  unit: 'ml',
                  created_at: 1000,
                  updated_at: 1000,
                },
              },
            ],
          },
        });
      }
    },
  });

  await f.database.write(async () => {
    await f.database.get('custom_vital_types').create((record) => {
      record._raw.id = provisionalTypeId;
      record.elderlyId = elderlyId;
      record.caregiverId = caregiverId;
      record.name = 'Diuresis';
      record.unit = 'ml';
    });
    await f.database.get('vital_signs').create((record) => {
      record._raw.id = vitalId;
      record.elderlyId = elderlyId;
      record.caregiverId = caregiverId;
      record.type = 'CUSTOM';
      record.valuePrimary = 280;
      record.valueSecondary = null;
      record.unit = 'ml';
      record.measuredAt = new Date(1700000000000);
      record.customVitalTypeId = provisionalTypeId;
      record.customName = 'Diuresis';
    });
  });

  await f.sync();

  assert.equal(pushAttempt, 2);
  const secondPushVital = (pushedPayloads[1].vital_signs?.created ?? []).concat(
    pushedPayloads[1].vital_signs?.updated ?? [],
  )[0];
  assert.equal(secondPushVital.custom_vital_type_id, canonicalTypeId);

  // Canonical custom_vital_type exists locally and provisional was dropped.
  const localTypes = await f.database.get('custom_vital_types').query().fetch();
  assert.deepEqual(
    localTypes.map((row) => row.id),
    [canonicalTypeId],
  );

  // Local vital_sign now references canonicalTypeId and is updated locally cleanly.
  const storedVital = await f.database.get('vital_signs').find(vitalId);
  assert.equal(storedVital.customVitalTypeId, canonicalTypeId);
  assert.equal(storedVital.customName, 'Diuresis');
  // Next incremental sync clears the post-remap local update as an idempotent no-op.
  await f.sync();
  assert.equal(await countPendingChanges(f.database), 0);
});
