import { z } from 'zod';
import { AUTH_ERRORS } from '../errors';

export const loginSchema = z.object({
  email: z.string().min(1, AUTH_ERRORS.EMAIL_REQUIRED).email(AUTH_ERRORS.EMAIL_INVALID),
  password: z.string().min(1, AUTH_ERRORS.PASSWORD_REQUIRED),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const signupSchema = z.object({
  username: z.string()
    .min(3, AUTH_ERRORS.USERNAME_TOO_SHORT)
    .max(30, AUTH_ERRORS.USERNAME_TOO_LONG)
    .regex(/^[a-zA-Z0-9_]+$/, AUTH_ERRORS.USERNAME_INVALID),
  email: z.string()
    .min(1, AUTH_ERRORS.EMAIL_REQUIRED)
    .email(AUTH_ERRORS.EMAIL_INVALID),
  password: z.string()
    .min(12, AUTH_ERRORS.PASSWORD_TOO_SHORT)
    .regex(/[A-Z]/, AUTH_ERRORS.PASSWORD_NO_UPPERCASE)
    .regex(/[a-z]/, AUTH_ERRORS.PASSWORD_NO_LOWERCASE)
    .regex(/[0-9]/, AUTH_ERRORS.PASSWORD_NO_NUMBER)
    .regex(/[^A-Za-z0-9]/, AUTH_ERRORS.PASSWORD_NO_SPECIAL),
  confirmPassword: z.string().min(1, AUTH_ERRORS.PASSWORD_REQUIRED)
}).refine((data) => data.password === data.confirmPassword, {
  message: AUTH_ERRORS.PASSWORDS_DO_NOT_MATCH,
  path: ["confirmPassword"],
});

export type SignupFormData = z.infer<typeof signupSchema>;
