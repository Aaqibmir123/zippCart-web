import { PasswordSettings } from "../../../features/auth/password-settings";
import { RecoveryEmailSettings } from "../../../features/auth/recovery-email-settings";
import { PricingSettings } from "../../../features/admin/pricing/pricing-settings";
import { PackingSettings } from "../../../features/admin/shipping/packing-settings";
export default function AdminSettingsPage() {
  return (
    <div className="space-y-10">
      <PricingSettings />
      <PackingSettings />
      <PasswordSettings />
      <RecoveryEmailSettings />
    </div>
  );
}
