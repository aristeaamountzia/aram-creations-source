type AdminClaims = { admin?: unknown; email?: string; email_verified?: boolean };

export function hasAdminAccess(user: AdminClaims | null, adminEmail = 'aristeaamnta@gmail.com') {
  return user?.admin === true ||
    (user?.email_verified === true && user.email?.toLowerCase() === adminEmail.toLowerCase());
}
