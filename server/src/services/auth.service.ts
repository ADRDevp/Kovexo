import bcrypt from 'bcryptjs';
import { UserRole } from '@prisma/client';
import type { AuthResponseDTO, LoginInput, RegisterInput, UserDTO } from '@kovexo/shared';
import { prisma } from '../lib/prisma.js';
import { signAccessToken } from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';
import { toUserDTO } from '../utils/mappers.js';

export async function registerUser(input: RegisterInput): Promise<AuthResponseDTO> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) {
    throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const created = await prisma.user.create({
    data: {
      email: normalizedEmail,
      passwordHash,
      name: input.name.trim(),
      role: UserRole.CUSTOMER,
    },
  });

  const user = toUserDTO(created);
  const accessToken = signAccessToken(user);
  return { accessToken, user };
}

export async function loginUser(input: LoginInput): Promise<AuthResponseDTO> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const found = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });
  if (!found) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const isPasswordValid = await bcrypt.compare(input.password, found.passwordHash);
  if (!isPasswordValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const user = toUserDTO(found);
  const accessToken = signAccessToken(user);
  return { accessToken, user };
}

export async function getUserProfile(userId: string): Promise<UserDTO> {
  const found = await prisma.user.findUnique({
    where: { id: userId },
  });
  if (!found) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User account not found');
  }
  return toUserDTO(found);
}
