import { format } from 'date-fns';
import type { DailyTask, FamilyCoordinatorResponse, RoutineResponse } from '@/api/types';

/**
 * Datos hardcodeados con la misma forma que las respuestas de kedeia-backend.
 * Mientras no haya conexión real, los endpoints de `@/api/endpoints/*` leen y mutan este "store".
 * Al conectar la API, se borra este archivo y los endpoints llaman al backend.
 */

export const MOCK_ELDERLY_ID = 'mock-elderly-1';

export const mockFamilyCoordinator: FamilyCoordinatorResponse = {
  userId: 'mock-coordinator-1',
  firstName: 'Laura',
  lastName: 'García',
  email: 'laura@kedeia.test',
  role: 'FAMILY_COORDINATOR',
  elderlyId: MOCK_ELDERLY_ID,
};

const today = format(new Date(), 'yyyy-MM-dd');

function routine(
  id: string,
  title: string,
  description: string,
  scheduledTime: string,
): RoutineResponse {
  return {
    id,
    elderlyId: MOCK_ELDERLY_ID,
    title,
    description,
    recurrence: 'DAILY',
    scheduledTime,
  };
}

export const mockRoutines: RoutineResponse[] = [
  routine('r1', 'Aseo matutino', 'Lavado de cara, manos, higiene dental y peinado.', '08:00'),
  routine(
    'r2',
    'Desayuno',
    'Preparar y asistir en el desayuno. Verificar ingesta mínima.',
    '09:00',
  ),
  routine(
    'r3',
    'Paseo y ejercicio suave',
    'Paseo de 20 minutos por el parque o ejercicios de movilidad en casa.',
    '11:00',
  ),
  routine(
    'r4',
    'Siesta supervisada',
    'Asistir al adulto mayor a descansar. Verificar postura adecuada.',
    '14:30',
  ),
  routine(
    'r5',
    'Higiene nocturna',
    'Aseo completo, cambio de ropa y preparación para dormir.',
    '21:00',
  ),
];

function task(
  id: string,
  routineId: string,
  status: DailyTask['status'],
  completedAt: string | null,
  notes: string | null,
): DailyTask {
  const source = mockRoutines.find((item) => item.id === routineId)!;
  return {
    id,
    elderlyId: MOCK_ELDERLY_ID,
    routineId,
    routineTitle: source.title,
    routineDescription: source.description,
    scheduledTime: source.scheduledTime,
    recurrence: source.recurrence,
    caregiverId: null,
    caregiverName: null,
    scheduledDate: today,
    status,
    completedAt: completedAt ? `${today}T${completedAt}:00` : null,
    notes,
  };
}

export const mockDailyTasks: DailyTask[] = [
  task('t1', 'r1', 'COMPLETED', '08:15', 'Sin incidencias. Buen ánimo.'),
  task('t2', 'r2', 'COMPLETED', '09:10', 'Comió bien, terminó el zumo.'),
  task('t3', 'r3', 'PENDING', null, null),
  task('t4', 'r4', 'PENDING', null, null),
  task('t5', 'r5', 'PENDING', null, null),
];

export function nextMockId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}
