import { z } from 'zod';

export const UserEventTypeSchema = z.enum(['VIEW', 'ADD_TO_CART', 'PURCHASE']);
export type UserEventType = z.infer<typeof UserEventTypeSchema>;

export const EVENT_WEIGHTS = {
  VIEW: 1.0,
  ADD_TO_CART: 3.0,
  PURCHASE: 5.0,
} as const satisfies Record<UserEventType, number>;

export const UserEventDTOSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1).nullable(),
  sessionId: z.string().min(1),
  productId: z.string().min(1),
  eventType: UserEventTypeSchema,
  weight: z.number().positive(),
  createdAt: z.string().datetime(),
});
export type UserEventDTO = z.infer<typeof UserEventDTOSchema>;

export const TrackEventInputSchema = z.object({
  sessionId: z.string().min(1).max(128),
  productId: z.string().min(1),
  eventType: UserEventTypeSchema,
});
export type TrackEventInput = z.infer<typeof TrackEventInputSchema>;
