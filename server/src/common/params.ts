import { z } from 'zod';
import { isLocalDate } from './dates.js';

export const uuidParam = z.uuid('잘못된 주소예요');
export const dateParam = z.string().refine(isLocalDate, '날짜는 YYYY-MM-DD 예요');
export const monthQuery = z.string().optional();
