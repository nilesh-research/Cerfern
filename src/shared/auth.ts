import { z } from 'zod';
import { ROLES } from './enums';
import { email, singleLine } from './primitives';

export const PASSWORD_MIN = 12;
export const password = z
  .string()
  .min(PASSWORD_MIN, { error: `Use at least ${PASSWORD_MIN} characters` })
  .max(256, { error: 'Password is too long' });

export const loginInput = z.strictObject({
  email,
  password: z.string().min(1).max(256),
  totp: z
    .string()
    .regex(/^(\d{6}|[a-z0-9]{5}-[a-z0-9]{5})$/i)
    .optional(),
});
export const changePasswordInput = z.strictObject({ currentPassword: z.string().min(1).max(256), newPassword: password });
export const resetRequestInput = z.strictObject({ email });
export const resetConfirmInput = z.strictObject({ token: z.string().min(32).max(256), newPassword: password });
export const totpVerifyInput = z.strictObject({ code: z.string().regex(/^\d{6}$/, { error: 'Enter the 6-digit code' }) });
export const totpDisableInput = z.strictObject({ password: z.string().min(1).max(256) });

export const userCreateInput = z.strictObject({
  email,
  name: singleLine(80).pipe(z.string().min(1)),
  role: z.enum(ROLES),
  password,
});
export const userUpdateInput = z.strictObject({
  name: singleLine(80).pipe(z.string().min(1)).optional(),
  role: z.enum(ROLES).optional(),
  disabled: z.boolean().optional(),
});

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: (typeof ROLES)[number];
  totpEnabled: boolean;
  mustChangePassword: boolean;
}
