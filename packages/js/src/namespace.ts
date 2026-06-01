/**
 * Validates the implementation-chosen namespace prefix per spec §3.3.
 * Spec regex: ^[a-z0-9][a-z0-9-]{0,15}$
 */

const NAMESPACE_REGEX = /^[a-z0-9][a-z0-9-]{0,15}$/

export function isValidNamespace(namespace: string): boolean {
  return NAMESPACE_REGEX.test(namespace)
}

export function validateNamespace(namespace: string): void {
  if (!isValidNamespace(namespace)) {
    throw new Error(
      `Invalid namespace "${namespace}": must match /^[a-z0-9][a-z0-9-]{0,15}$/ (1-16 chars, lowercase ASCII letters / digits / hyphen, no leading hyphen)`,
    )
  }
}
