export interface EmailSuppressionPort {
  suppress(email: string): Promise<void>;
  isSuppressed(email: string): Promise<boolean>;
}
