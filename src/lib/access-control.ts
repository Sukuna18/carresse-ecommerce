export type EcomRole = "ADMIN";

export function isKnownRole(role: string | null | undefined): role is EcomRole {
  return role === "ADMIN";
}

/** Routes storefront publiques en lecture seule (GET). */
export function isPublicStorefrontPath(pathname: string, method: string) {
  return method === "GET" && pathname.startsWith("/api/storefront/");
}

export function getDefaultAdminPath(_role: EcomRole) {
  return "/admin/dashboard";
}

export function canAccessAdminPath(_role: string | null | undefined, _pathname: string) {
  // Un seul rôle, tout /admin/* est accessible une fois authentifié
  void _role; void _pathname;
  return true;
}

export function canAccessApiPath(_role: string | null | undefined, _pathname: string, _method: string) {
  void _role; void _pathname; void _method;
  return true;
}