"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import { ImagePlus, QrCode, Save, Trash2, Upload, X } from "lucide-react";
import { Badge, Button, Input, useToast, cn } from "@orinth/ui";
import type { PaymentAccountInfo } from "@orinth/types";
import { closeAnimatedDialog } from "@/lib/dialog-motion";
import { useAdminWorkspace } from "@/providers/admin-workspace-provider";

export interface PaymentAccountsDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Native modal dialog allowing operators to configure KBZPay and WavePay receiver accounts,
 * QR codes, and channel availability without editing server env files.
 */
export function PaymentAccountsDialog({ open, onClose }: PaymentAccountsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const requestClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) {
      onClose();
      return;
    }
    void closeAnimatedDialog(dialog, onClose);
  };

  return (
    <dialog
      ref={dialogRef}
      id="payment-accounts-dialog"
      aria-labelledby="payment-accounts-title"
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          requestClose();
        }
      }}
      className="orinth-dialog bg-card text-foreground border-border m-auto max-h-[90vh] w-[min(96vw,52rem)] overflow-hidden rounded-2xl border p-0 shadow-2xl"
    >
      {open && <PaymentAccountsContent onClose={requestClose} />}
    </dialog>
  );
}

function PaymentAccountsContent({ onClose }: { onClose: () => void }) {
  const { paymentAccounts } = useAdminWorkspace();

  return (
    <div className="flex max-h-[90vh] flex-col">
      <div className="border-border flex items-center justify-between gap-4 border-b px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="bg-accent text-accent-foreground flex size-9 items-center justify-center rounded-xl">
            <QrCode className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h1 id="payment-accounts-title" className="text-base font-extrabold">
              KBZPay & WavePay Receiver Accounts
            </h1>
            <p className="text-muted-foreground text-xs">
              Storefront customers transfer exact MMK totals to these active accounts.
            </p>
          </div>
        </div>

        <Button
          id="payment-accounts-close-btn"
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close payment accounts dialog"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto overscroll-contain px-5 py-5 md:grid-cols-2">
        {paymentAccounts.map((account) => (
          <PaymentAccountEditorCard key={account.method} account={account} />
        ))}
      </div>
    </div>
  );
}

function PaymentAccountEditorCard({ account }: { account: PaymentAccountInfo }) {
  const toast = useToast();
  const { savePaymentAccount, uploadCustomCover } = useAdminWorkspace();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [accountName, setAccountName] = useState(account.accountName);
  const [accountNumber, setAccountNumber] = useState(account.accountNumber);
  const [qrImageUrl, setQrImageUrl] = useState<string | null>(account.qrImageUrl ?? null);
  const [note, setNote] = useState(account.note ?? "");
  const [isActive, setIsActive] = useState(account.isActive ?? true);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [saving, setSaving] = useState(false);

  const label = account.method === "KPAY" ? "KBZPay (KPay)" : "WavePay";
  const prefix = account.method.toLowerCase();

  const handleQrFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploadingQr(true);
    try {
      const uploaded = await uploadCustomCover(file, "custom");
      setQrImageUrl(uploaded.url);
      toast.success(`${label} QR code image uploaded.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to upload QR code image.");
    } finally {
      setUploadingQr(false);
    }
  };

  const handleSave = async () => {
    const trimmedName = accountName.trim();
    const trimmedNumber = accountNumber.trim();
    if (!trimmedName || trimmedNumber.length < 3) {
      toast.error(`Please provide both ${label} account name and number.`);
      return;
    }

    setSaving(true);
    try {
      await savePaymentAccount({
        method: account.method,
        accountName: trimmedName,
        accountNumber: trimmedNumber,
        qrImageUrl,
        note: note.trim() ? note.trim() : null,
        isActive,
      });
      toast.success(`${label} receiver details updated.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : `Failed to save ${label} details.`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="border-border bg-secondary/40 flex flex-col justify-between gap-4 rounded-xl border p-4">
      <div className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-bold">{label}</span>
          <button
            id={`payment-account-toggle-${prefix}`}
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => setIsActive((prev) => !prev)}
            className="cursor-pointer"
          >
            <Badge
              variant={isActive ? "secondary" : "outline"}
              className={cn(
                "font-mono text-[10px]",
                isActive && "bg-instant-soft text-instant-foreground",
              )}
            >
              {isActive ? "Active" : "Disabled"}
            </Badge>
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`payment-name-${prefix}`} className="block text-xs font-semibold">
            Account Holder Name
          </label>
          <Input
            id={`payment-name-${prefix}`}
            value={accountName}
            onChange={(e) => setAccountName(e.target.value)}
            placeholder="e.g. Kyaw Zin"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`payment-number-${prefix}`} className="block text-xs font-semibold">
            Account / Phone Number
          </label>
          <Input
            id={`payment-number-${prefix}`}
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="09-XXX-XXX-XXX"
            className="font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`payment-note-${prefix}`} className="block text-xs font-semibold">
            Transfer Instruction Note
          </label>
          <Input
            id={`payment-note-${prefix}`}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Transfer exact MMK total and upload slip..."
          />
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold">QR Code Image (Optional)</span>
          <input
            ref={fileInputRef}
            id={`payment-qr-input-${prefix}`}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif"
            onChange={(e) => void handleQrFile(e)}
            className="sr-only"
          />

          <div className="border-border bg-card flex items-center gap-3 rounded-xl border p-2.5">
            {qrImageUrl ? (
              <div className="border-border relative size-16 shrink-0 overflow-hidden rounded-lg border">
                <Image
                  src={qrImageUrl}
                  alt={`${label} QR`}
                  fill
                  unoptimized
                  className="object-contain p-0.5"
                />
              </div>
            ) : (
              <div className="bg-secondary text-muted-foreground flex size-16 shrink-0 items-center justify-center rounded-lg">
                <ImagePlus className="size-5" aria-hidden="true" />
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              <Button
                id={`payment-qr-upload-${prefix}`}
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingQr}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="size-3.5" />
                {uploadingQr ? "Uploading..." : qrImageUrl ? "Change QR" : "Upload QR"}
              </Button>
              {qrImageUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setQrImageUrl(null)}
                  aria-label={`Remove ${label} QR code`}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <Button
        id={`payment-account-save-${prefix}`}
        type="button"
        disabled={saving || uploadingQr}
        onClick={() => void handleSave()}
        className="w-full"
      >
        <Save className="size-3.5" />
        {saving ? "Saving..." : `Save ${label}`}
      </Button>
    </div>
  );
}
