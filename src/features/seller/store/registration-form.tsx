"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useStoreRegistration } from "./use-store-registration";
import {
  storeCategories,
  steps,
  type DocumentPreviews,
  type RegistrationForm,
  type StoreInvitation,
} from "./registration-model";
import type { StoreDetails } from "../../../lib/contracts/store";
import { gstStatusLabels } from "../../../lib/contracts/store";
import { OwnerPhoneVerification } from "./owner-phone-verification";
import { DocumentUpload } from "./document-upload";
import {
  Button,
  Card,
  Check,
  Field,
  Heading,
  Notice,
  Select,
} from "../../../components/ui";
import { ConfirmButton } from "../../../components/confirm-button";

export function RegistrationFormScreen({
  existing,
  previews,
  onLeave,
  invitation,
}: {
  existing?: StoreDetails;
  previews?: DocumentPreviews;
  onLeave?: () => void;
  invitation?: StoreInvitation;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const target = pathname.startsWith("/seller/application")
    ? "/seller/application"
    : "/seller/store";
  const state = useStoreRegistration(
    existing,
    previews,
    () => router.push(target),
    invitation,
  );
  const [termsOpen, setTermsOpen] = useState(false);
  const leave = () => (onLeave ? onLeave() : router.push(target));
  const { form, update, errors, busy, step } = state;
  const formRef = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    if (!state.validationAttempt) return;
    const invalid = formRef.current?.querySelector<HTMLElement>(
      '[aria-invalid="true"]',
    );
    invalid?.focus({ preventScroll: true });
    invalid?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [state.validationAttempt]);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function field(
    name: keyof RegistrationForm,
    label: string,
    maxLength = 100,
    numeric = false,
  ) {
    return (
      <Field
        id={`store-${name}`}
        name={name}
        label={label}
        value={String(form[name] ?? "")}
        onChange={(event) =>
          update(
            name,
            numeric
              ? event.target.value.replace(/\D/g, "")
              : event.target.value,
          )
        }
        maxLength={maxLength}
        inputMode={numeric ? "numeric" : undefined}
        disabled={busy || ((!!existing || !!invitation) && name === "mobile")}
        error={errors[name]}
      />
    );
  }
  if (state.registeredPhone)
    return (
      <Card>
        <Heading
          title="Registration saved"
          description={`The store is linked to +91 ${state.registeredPhone}. Sign in with that number to view its status. Seller Mode becomes available after Admin approval.`}
        />
        <Button onClick={leave}>Back to store</Button>
      </Card>
    );
  return (
    <div className="mx-auto w-full max-w-4xl pb-6">
      <Heading
        title={existing ? "Edit store details" : "Register your store"}
        description={
          existing
            ? "Update your business information for Admin review."
            : "Set up your business on ZippCart."
        }
      />
      <ol
        aria-label="Registration progress"
        className="mb-6 grid grid-cols-4 gap-1 rounded-2xl border border-purple-100 bg-gradient-to-r from-purple-50 to-pink-50 p-2 sm:gap-2 sm:p-3"
      >
        {steps.map((item, index) => (
          <li
            key={item.label}
            aria-current={index === step ? "step" : undefined}
            className={`flex min-w-0 flex-col items-center gap-2 rounded-xl px-1 py-3 text-xs font-semibold sm:flex-row sm:justify-center sm:px-3 sm:text-sm ${index === step ? "bg-white text-purple-800 shadow-sm" : "text-slate-600"}`}
          >
            <span
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${index <= step ? "bg-purple-700 text-white" : "border border-purple-200 bg-white text-slate-600"}`}
            >
              {index + 1}
            </span>
            {item.label}
          </li>
        ))}
      </ol>
      <form
        ref={formRef}
        noValidate
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (await state.next())
            window.scrollTo({ top: 0, behavior: "instant" });
        }}
        className="space-y-5"
      >
        <div className="px-1">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-purple-700">
            Step {step + 1} of 4
          </p>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            {steps[step].title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {steps[step].subtitle}
          </p>
        </div>
        {step === 0 && (
          <>
            <Card>
              <div className="grid gap-5 sm:grid-cols-2">
                {field("storeName", "Store name")}
                {field("ownerName", "Owner full name")}
                {field("mobile", "Seller login number", 10, true)}
                <Select
                  id="store-category"
                  label="Store category"
                  value={form.category}
                  onChange={(value) => update("category", value)}
                  disabled={busy}
                  error={errors.category}
                  options={[
                    { value: "", label: "Choose category" },
                    ...storeCategories,
                  ]}
                />
                {form.category === "Other" &&
                  field("customCategory", "Your store category", 80)}
              </div>
              {existing && (
                <p className="mt-4 text-xs">
                  Your seller number stays linked to the store. Contact support
                  if it needs to change.
                </p>
              )}
            </Card>
            <OwnerPhoneVerification
              key={form.mobile}
              phone={form.mobile}
              loginPhone={state.loginPhone}
              verified={state.phoneVerified}
              onVerified={state.verifyPhone}
            />
          </>
        )}
        {step === 1 && (
          <Card>
            <div className="grid gap-5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                {field("address", "Full address", 350)}
              </div>
              {field("locality", "Area / Locality")}
              {field("pincode", "Pincode", 6, true)}
            </div>
          </Card>
        )}
        {step === 2 && (
          <Card>
            <div className="mb-6 grid gap-5 border-b border-slate-100 pb-6 sm:grid-cols-2">
              <Select
                id="store-gst-status"
                label="GST status"
                value={form.gstStatus}
                onChange={(value) =>
                  update("gstStatus", value as RegistrationForm["gstStatus"])
                }
                options={[
                  { value: "", label: "Choose GST status" },
                  ...Object.entries(gstStatusLabels).map(([value, label]) => ({
                    value,
                    label,
                  })),
                ]}
                disabled={busy}
                error={errors.gstStatus}
              />
              {form.gstStatus === "registered" && (
                <Field
                  id="store-gstin"
                  name="gstin"
                  label="GSTIN"
                  value={form.gstin}
                  onChange={(event) =>
                    update("gstin", event.target.value.toUpperCase())
                  }
                  maxLength={15}
                  autoCapitalize="characters"
                  spellCheck={false}
                  disabled={busy}
                  error={errors.gstin}
                />
              )}
              <p className="text-sm leading-6 text-slate-600 sm:col-span-2">
                Select your current status. You can apply without GST
                registration. Shop / trade licence is optional.
              </p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {(
                [
                  ["storePhoto", "Store front photo"],
                  ["aadhaarCard", "Aadhaar card"],
                  ["panCard", "PAN card"],
                  ["shopLicense", "Shop / trade licence (optional)"],
                ] as const
              ).map(([name, label]) => (
                <DocumentUpload
                  key={name}
                  label={label}
                  value={form[name]}
                  onChange={(value) => update(name, value)}
                  disabled={busy}
                  error={errors[name]}
                />
              ))}
            </div>
          </Card>
        )}
        {step === 3 && (
          <Card>
            <div className="space-y-5">
              <Select
                id="store-payout-method"
                label="Payout method"
                value={form.payoutMethod}
                onChange={(value) =>
                  update("payoutMethod", value as "upi" | "bank")
                }
                options={[
                  { value: "upi", label: "UPI" },
                  { value: "bank", label: "Bank account" },
                ]}
                disabled={busy}
              />
              {form.payoutMethod === "upi" ? (
                field("upi", "UPI ID", 256)
              ) : (
                <div className="grid gap-5 sm:grid-cols-2">
                  {field("accountHolder", "Account holder")}
                  {field("accountNumber", "Account number", 18, true)}
                  <Field
                    id="store-ifsc"
                    name="ifsc"
                    label="IFSC"
                    value={form.ifsc}
                    onChange={(event) =>
                      update("ifsc", event.target.value.toUpperCase())
                    }
                    maxLength={11}
                    disabled={busy}
                    error={errors.ifsc}
                  />
                </div>
              )}
              <Button
                variant="secondary"
                onClick={() => setTermsOpen(!termsOpen)}
              >
                {termsOpen ? "Hide Seller Terms" : "Read Seller Terms"}
              </Button>
              {termsOpen && (
                <div className="rounded-xl bg-slate-50 p-4 text-sm leading-7">
                  <h2 className="font-bold">Store registration terms</h2>
                  <p>
                    Provide accurate store, owner, address and payout details.
                    Only share documents you are authorised to provide.
                  </p>
                  <p>
                    By submitting, you agree to send your store photo, Aadhaar
                    card, PAN card, any optional shop / trade licence and payout
                    details to ZippCart for seller registration. Your acceptance
                    is recorded with this application.
                  </p>
                  <p>
                    You confirm that you are authorised to register this store
                    and that the supplied identity and any optional licence
                    documents belong to the owner or business.
                  </p>
                  <p>
                    A submitted registration requires review before a store
                    becomes active. Submitting does not activate your store.
                  </p>
                </div>
              )}
              <Check
                label="I have read and accept the Seller Terms."
                checked={form.acceptedTerms}
                onChange={(value) => update("acceptedTerms", value)}
                disabled={busy}
              />
              {errors.acceptedTerms && (
                <Notice error>{errors.acceptedTerms}</Notice>
              )}
            </div>
          </Card>
        )}
        {state.submissionError && (
          <Notice error>{state.submissionError}</Notice>
        )}
        <div className="flex flex-wrap justify-between gap-3 border-t border-slate-200 pt-5 [&>button]:flex-1 sm:[&>button]:flex-none">
          {step ? (
            <Button variant="secondary" disabled={busy} onClick={state.back}>
              Previous step
            </Button>
          ) : (
            <ConfirmButton
              label="Leave"
              title="Leave store registration?"
              message="Unsaved details will be cleared when you leave."
              danger
              disabled={busy}
              onConfirm={async () => leave()}
            />
          )}
          <Button type="submit" disabled={busy}>
            {busy
              ? "Saving…"
              : step === 3
                ? existing
                  ? "Submit changes for review"
                  : "Submit registration"
                : "Continue"}
          </Button>
        </div>
      </form>
    </div>
  );
}
