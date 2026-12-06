import { z } from 'zod';
import { NOTICE_PERIOD_DAYS } from '@/constants/notice-period';

export const basicDetailsSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  phone: z.string().regex(/^\d{10}$/, 'Phone must be 10 digits'),
  city: z.string().optional(),
  area: z.string().optional(),
});

const currentYear = new Date().getFullYear();

export const educationSchema = z.object({
  graduation: z.string().optional(),
  graduationYear: z.coerce.number().min(1980).max(currentYear + 6, `Year must not be greater than ${currentYear + 6}`).optional(),
  postGraduation: z.string().optional(),
  pgYear: z.coerce.number().min(1980).max(currentYear + 6, `Year must not be greater than ${currentYear + 6}`).optional(),
  certifications: z.array(z.object({
    name: z.string(),
    certificate: z.string().optional(),
    certificateDisplayUrl: z.string().optional(),
  })).default([]),
});

export const workExperienceSchema = z
  .object({
  employmentStatus: z.enum(['WORKING', 'NON_WORKING', 'FRESHER'], {
    message: 'Select your employment status',
  }),
  lastWorkedYear: z.coerce.number().min(1980, 'Year must be 1980 or later').max(currentYear, `Year must not be greater than ${currentYear}`).optional(),
  itExperienceYears: z.coerce.number().min(0).max(50).default(0),
  itExperienceMonths: z.coerce.number().min(0).max(11).default(0),
  nonItExperienceYears: z.coerce.number().min(0).max(50).default(0),
  nonItExperienceMonths: z.coerce.number().min(0).max(11).default(0),
  // Lakhs per annum; asked only while Working (NaN = left empty)
  currentCtc: z.number().min(0, 'CTC cannot be negative').max(999, 'Enter CTC in lakhs, e.g. 4.5').optional().or(z.nan()),
  noticePeriodDays: z.number().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.employmentStatus !== 'WORKING') return;
    if (v.currentCtc === undefined || Number.isNaN(v.currentCtc)) {
      ctx.addIssue({ code: 'custom', path: ['currentCtc'], message: 'Enter your current CTC' });
    }
    if (v.noticePeriodDays === undefined || !NOTICE_PERIOD_DAYS.includes(v.noticePeriodDays)) {
      ctx.addIssue({ code: 'custom', path: ['noticePeriodDays'], message: 'Select your notice period' });
    }
  });

export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Must contain at least one lowercase letter')
      .regex(/\d/, 'Must contain at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type BasicDetailsFormValues = z.infer<typeof basicDetailsSchema>;
export type EducationFormValues = z.infer<typeof educationSchema>;
export type WorkExperienceFormValues = z.infer<typeof workExperienceSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
