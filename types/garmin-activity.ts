import { z } from "zod";

const measure = z.number().finite().nonnegative().nullable();
export const garminMetricsSchema = z.object({
  distanceMeters: measure,
  timerSeconds: measure,
  elapsedSeconds: measure,
  movingSeconds: measure,
  paceSecondsPerKm: measure,
  averageHeartRate: measure,
  maxHeartRate: measure,
  ascentMeters: measure,
  averageCadence: measure,
  calories: measure,
  startLatitude: z.number().min(-90).max(90).nullable(),
  startLongitude: z.number().min(-180).max(180).nullable(),
});
export const garminActivitySchema = z.object({
  id: z.string().uuid(),
  providerActivityId: z.string().regex(/^[1-9][0-9]{0,19}$/),
  name: z.string().nullable(),
  type: z.string().nullable(),
  startedAt: z.string().datetime().nullable(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  deviceName: z.string().nullable(),
  attribution: z.string(),
  metrics: garminMetricsSchema,
  recordedRpe: z.number().min(0).max(10).nullable(),
  workoutFeel: z.number().min(0).max(100).nullable(),
  fileStatus: z.enum([
    "not_received",
    "pending",
    "processing",
    "retry",
    "ready",
    "failed",
    "unavailable",
  ]),
  ready: z.boolean(),
  prefill: z.object({
    distanceInMeters: measure,
    durationInSeconds: measure,
    paceInSeconds: measure,
    rpe: z.number().min(0).max(10).nullable(),
    executionDay: z.string().datetime().nullable(),
    link: z.string().url(),
    comments: z.null(),
  }),
});
export const garminCandidateSchema = z.object({
  id: z.string(),
  source: z.enum(["workouts", "workout"]),
  title: z.string().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  overdue: z.boolean(),
});
export const garminCandidatesSchema = z.object({
  items: z.array(garminCandidateSchema),
  total: z.number().int().nonnegative(),
  sameDayCount: z.number().int().nonnegative(),
  overdueCount: z.number().int().nonnegative(),
  autoSelect: garminCandidateSchema.nullable(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export const garminResolveSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("pending_sync"),
    retryAfterSeconds: z.number().positive(),
    activity: garminActivitySchema.optional(),
    link: z.string().url().optional(),
  }),
  z.object({
    status: z.literal("ready"),
    activity: garminActivitySchema,
    candidates: garminCandidatesSchema,
  }),
  z.object({
    status: z.literal("unsupported_activity"),
    activity: garminActivitySchema,
  }),
  z.object({
    status: z.literal("already_finalized"),
    activity: garminActivitySchema,
    finishedId: z.number().int().positive(),
  }),
]);
export type GarminActivity = z.infer<typeof garminActivitySchema>;
export type GarminCandidate = z.infer<typeof garminCandidateSchema>;
export type GarminCandidates = z.infer<typeof garminCandidatesSchema>;
export type GarminResolveResult = z.infer<typeof garminResolveSchema>;
export type GarminFinalizeInput = {
  workoutId: string;
  workoutSource: GarminCandidate["source"];
  rpe?: number | null;
  comments?: string;
  outdoor?: boolean;
  distanceMeters?: number | null;
  timerSeconds?: number | null;
  paceSecondsPerKm?: number | null;
};
