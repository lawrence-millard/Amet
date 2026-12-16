export async function completeAccountDeletion(
  signOut: () => Promise<unknown>,
  leaveSettings: () => void,
): Promise<void> {
  await signOut().catch(() => undefined);
  leaveSettings();
}

export async function handleAccountDeletionResponse(
  response: Response,
  complete: () => Promise<void>,
): Promise<{ warning?: string; error?: string }> {
  const body = await response.json() as {
    ok?: unknown;
    warning?: unknown;
    error?: unknown;
  };
  const warning = typeof body.warning === "string" && body.warning.trim()
    ? body.warning
    : null;

  if (response.ok && warning) return { warning };

  if (response.ok && response.status !== 202 && body.ok === true) {
    await complete();
    return {};
  }

  return {
    error: typeof body.error === "string" ? body.error : "Failed to delete account.",
  };
}
