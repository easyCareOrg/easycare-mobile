import { Q } from '@nozbe/watermelondb';
import type { Observable } from 'rxjs';
import {
  PANTRY_NOTE_MAX,
  addQuantities,
  cleanPantryBrand,
  cleanPantryName,
  cleanPantryNote,
  cleanPantryQuantity,
  cleanPantryUnit,
  findBoughtMatch,
  findPendingDuplicate,
  increaseDecision,
  type IncreaseDecision,
} from '@/domain/pantry';
import { database } from '../index';
import { writeLocal } from '../localWrites';
import { PantryItem } from '../models';

export type PantryInvalidReason =
  | 'empty'
  | 'tooLong'
  | 'noteTooLong'
  | 'quantityRequired'
  | 'quantityInvalid'
  | 'unitTooLong'
  | 'brandTooLong';

export type AddPantryItemResult =
  | { kind: 'created' }
  | { kind: 'duplicate'; existingId: string; decision: IncreaseDecision }
  | { kind: 'reactivated' }
  | { kind: 'invalid'; reason: PantryInvalidReason };

interface PantryFormInput {
  name: string;
  quantity: string;
  unit: string;
  brand: string;
  note: string;
}

interface CleanPantryInput {
  name: string;
  quantity: number;
  unit: string | null;
  brand: string | null;
  note: string | null;
}

const collection = () => database.get<PantryItem>('pantry_items');

function cleanPantryInput(
  input: PantryFormInput,
): { ok: true; value: CleanPantryInput } | { ok: false; reason: PantryInvalidReason } {
  const name = cleanPantryName(input.name);
  if (!name.ok) return { ok: false, reason: name.reason };
  const quantity = cleanPantryQuantity(input.quantity);
  if (!quantity.ok) {
    return {
      ok: false,
      reason: quantity.reason === 'required' ? 'quantityRequired' : 'quantityInvalid',
    };
  }
  const unit = cleanPantryUnit(input.unit);
  if (!unit.ok) return { ok: false, reason: 'unitTooLong' };
  const brand = cleanPantryBrand(input.brand);
  if (!brand.ok) return { ok: false, reason: 'brandTooLong' };
  const note = cleanPantryNote(input.note);
  if (note !== null && note.length > PANTRY_NOTE_MAX) return { ok: false, reason: 'noteTooLong' };
  return {
    ok: true,
    value: {
      name: name.value,
      quantity: quantity.value,
      unit: unit.value,
      brand: brand.value,
      note,
    },
  };
}

export function observePantryItems(elderlyId: string): Observable<PantryItem[]> {
  return collection()
    .query(Q.where('elderly_id', elderlyId), Q.sortBy('created_at', Q.desc))
    .observeWithColumns([
      'name',
      'quantity',
      'unit',
      'brand',
      'note',
      'status',
      'bought_by',
      'bought_at',
    ]);
}

export async function addPantryItem(
  input: PantryFormInput & { elderlyId: string; addedById: string },
): Promise<AddPantryItemResult> {
  const cleaned = cleanPantryInput(input);
  if (!cleaned.ok) {
    return { kind: 'invalid', reason: cleaned.reason };
  }
  const data = cleaned.value;

  return writeLocal(async (): Promise<AddPantryItemResult> => {
    const items = await collection().query(Q.where('elderly_id', input.elderlyId)).fetch();

    const duplicate = findPendingDuplicate(items, data.name);
    if (duplicate) {
      return {
        kind: 'duplicate',
        existingId: duplicate.id,
        decision: increaseDecision(
          { quantity: duplicate.quantity, unit: duplicate.unit },
          { quantity: data.quantity, unit: data.unit },
        ),
      };
    }

    const bought = findBoughtMatch(items, data.name);
    if (bought) {
      await bought.update((record) => {
        record.status = 'PENDING';
        record.boughtBy = null;
        record.boughtAt = null;
        record.quantity = data.quantity;
        record.unit = data.unit;
        if (data.brand !== null) {
          record.brand = data.brand;
        }
        if (data.note !== null) {
          record.note = data.note;
        }
      });
      return { kind: 'reactivated' };
    }

    await collection().create((record) => {
      record.elderlyId = input.elderlyId;
      record.name = data.name;
      record.quantity = data.quantity;
      record.unit = data.unit;
      record.brand = data.brand;
      record.note = data.note;
      record.status = 'PENDING';
      record.addedBy = input.addedById;
      record.boughtBy = null;
      record.boughtAt = null;
    });
    return { kind: 'created' };
  });
}

export async function increasePantryItemQuantity(id: string, quantity: number): Promise<void> {
  await writeLocal(async () => {
    const item = await collection().find(id);
    await item.update((record) => {
      record.quantity =
        record.quantity === null ? quantity : addQuantities(record.quantity, quantity);
    });
  });
}

export async function updatePantryItem(id: string, input: PantryFormInput): Promise<void> {
  const cleaned = cleanPantryInput(input);
  if (!cleaned.ok) {
    throw new Error(`Invalid pantry item: ${cleaned.reason}`);
  }
  const data = cleaned.value;

  await writeLocal(async () => {
    const item = await collection().find(id);
    await item.update((record) => {
      record.name = data.name;
      record.quantity = data.quantity;
      record.unit = data.unit;
      record.brand = data.brand;
      record.note = data.note;
    });
  });
}

export async function setPantryItemBought(
  id: string,
  boughtById: string,
  bought: boolean,
): Promise<void> {
  await writeLocal(async () => {
    const item = await collection().find(id);
    await item.update((record) => {
      record.status = bought ? 'BOUGHT' : 'PENDING';
      record.boughtBy = bought ? boughtById : null;
      record.boughtAt = bought ? Date.now() : null;
    });
  });
}

export async function deletePantryItem(id: string): Promise<void> {
  await writeLocal(async () => {
    const item = await collection().find(id);
    await item.markAsDeleted();
  });
}

export async function clearBoughtPantryItems(elderlyId: string): Promise<number> {
  return writeLocal(async () => {
    const bought = await collection()
      .query(Q.where('elderly_id', elderlyId), Q.where('status', 'BOUGHT'))
      .fetch();
    for (const item of bought) {
      await item.markAsDeleted();
    }
    return bought.length;
  });
}
