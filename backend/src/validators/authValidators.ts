import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(72, 'Password must be 72 characters or fewer.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/[0-9]/, 'Password must include at least one number.')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character.');

export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .min(1, 'Email address is required.')
      .email('Please enter a valid email address.')
      .transform((v) => v.toLowerCase()),
    password: z.string().min(1, 'Password is required.').max(72, 'Password is too long.'),
  })
  .strict();

/**
 * `.strict()` rejects any unexpected fields such as `role`, `cgpa`,
 * `isElectiveEligible`, or `accountStatus` — preventing privilege escalation!
 */
export const studentRegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(120, 'Full name is too long.'),
    registerNumber: z
      .string()
      .trim()
      .min(4, 'Register number must be at least 4 characters.')
      .max(30, 'Register number is too long.')
      .regex(/^[A-Za-z0-9-]+$/, 'Register number can only contain letters, numbers, and hyphens.')
      .transform((v) => v.toUpperCase()),
    email: z
      .string()
      .trim()
      .min(1, 'Email address is required.')
      .email('Please enter a valid email address.')
      .transform((v) => v.toLowerCase()),
    departmentId: z.string().uuid('Please select a valid department.'),
    semesterId: z.string().uuid('Please select a valid semester.'),
    sectionId: z.string().uuid('Please select a valid section.'),
    yearOfStudy: z.coerce.number().int().min(1, 'Select year 1–4.').max(4, 'Select year 1–4.'),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .strict()
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.').max(72),
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .strict()
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ['confirmNewPassword'],
    message: 'New passwords do not match.',
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ['newPassword'],
    message: 'New password must be different from your current password.',
  });

export type LoginInput = z.infer<typeof loginSchema>;
export type StudentRegisterInput = z.infer<typeof studentRegisterSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
