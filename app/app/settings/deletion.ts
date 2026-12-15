export async function completeAccountDeletion(
  signOut: () => Promise<unknown>,
  leaveSettings: () => void,
): Promise<void> {
  await signOut().catch(() => undefined);
  leaveSettings();
}
