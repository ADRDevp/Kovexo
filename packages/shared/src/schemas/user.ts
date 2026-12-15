import { z } from 'zod';

export const UserRoleSchema = z.enum(['CUSTOMER', 'ADMIN']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const UserDTOSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  name: z.string().min(1).max(120),
  role: UserRoleSchema,
  createdAt: z.string().datetime(),
});
export type UserDTO = z.infer<typeof UserDTOSchema>;

export const RegisterInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  name: z.string().min(2).max(120),
});
export type RegisterInput = z.infer<typeof RegisterInputSchema>;

export const LoginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const AuthResponseDTOSchema = z.object({
  accessToken: z.string().min(1),
  user: UserDTOSchema,
});
export type AuthResponseDTO = z.infer<typeof AuthResponseDTOSchema>;
