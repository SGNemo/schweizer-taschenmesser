import { z } from 'zod';
import { isKnownZone } from '@/core/time/zones';

/** A full hour of the day, 0–24; `workTo` 24 is the end of the day. */
const hour = z.number().int().min(0).max(24);

/** One place whose time is shown: the person's own name for it and the IANA zone. The envelope is added by createRepo(). */
export const placeSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    zone: z.string().min(1).max(64).refine(isKnownZone, 'unknown time zone'),
    /** Position in the list and on the widget; lower first. Internal (the data API leaves it out): imports start at 0. */
    order: z.number().int().min(0).default(0),
    /**
     * Working hours on the place's wall clock, full hours (meeting planner, package 3). `workFrom` > `workTo` is a
     * night shift over midnight; never equal. Default 9–17.
     */
    workFrom: hour.default(9),
    workTo: hour.default(17),
    /**
     * Position for "Wetter bei Orten" (package 4), from the offline city table (`core/time/cityCoords.ts`, 0.1°), set
     * when the place is added or renamed. Optional: a bare zone has none; places stored before version 3 got it by
     * migration.
     */
    lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(),
  })
  .refine((p) => p.workFrom !== p.workTo && p.workFrom < 24 && p.workTo > 0, {
    message: 'working hours need a start before the end',
    path: ['workTo'],
  });

export type Place = z.output<typeof placeSchema>;
