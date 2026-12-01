import { ShieldCheck } from 'lucide-react';
import { ModalShell } from './ui/ModalShell';

interface LegalComplianceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function LegalComplianceModal({ isOpen, onClose }: LegalComplianceModalProps) {
  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Privacy, Health Disclaimer & Disclosures"
      titleId="legal-modal-title"
      icon={<ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />}
      footer={
        <div className="flex justify-end">
          <button type="button" onClick={onClose} className="hp-btn-primary w-full sm:w-auto text-xs">
            Close
          </button>
        </div>
      }
    >
      <div className="p-5 space-y-5 text-xs sm:text-sm text-slate-600 leading-relaxed">
        <section className="space-y-1.5">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            1. Educational Wellness Disclaimer
          </h3>
          <p>
            HydraPrep provides whole-food meal planning, macronutrient calculations, and micronutrient reference data for general fitness and nutritional education only. It is not medical advice, clinical diagnosis, or a substitute for consultation with a qualified physician or registered dietitian.
          </p>
        </section>

        <section className="space-y-1.5">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            2. Privacy Policy (On-Device Storage)
          </h3>
          <p>
            Your age, weight, height, dietary preferences, meal checkmarks, and grocery lists are stored strictly locally on your device using browser storage (<code className="font-mono text-slate-800">localStorage</code>). HydraPrep does not require an account, does not sell personal health metrics, and does not upload biometric data to external servers.
          </p>
          <p>
            When you tap an external storefront button, HydraPrep opens the store in your native browser or shopping app. Third-party stores operate under their own privacy policies.
          </p>
        </section>

        <section className="space-y-1.5 bg-slate-50 border border-slate-200 rounded-xl p-4">
          <h3 className="font-display text-sm font-semibold text-slate-900">
            3. Affiliate &amp; Partner Disclosure
          </h3>
          <p className="font-medium text-slate-800">
            As an Amazon Associate I earn from qualifying purchases.
          </p>
          <p>
            Whole foods in HydraPrep are selected strictly on micronutrient density and regional cost efficiency. Storefront links help keep HydraPrep free with zero subscription paywalls and carry no extra cost to you.
          </p>
        </section>
      </div>
    </ModalShell>
  );
}
