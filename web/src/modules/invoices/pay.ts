import { formatMoney } from '@/core/money';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { formatIban } from './iban';
import { paymentBlock, remainingMinor } from './logic';
import type { Invoice } from './schema';
import { tInvoices } from '@/strings.invoices';

/** Copies payee, IBAN, reference and the amount still to pay as one block for the banking app. */
export async function copyPaymentData(
  i: Pick<
    Invoice,
    'payee' | 'iban' | 'bic' | 'reference' | 'amountMinor' | 'payments' | 'currency'
  >,
): Promise<void> {
  const l = tInvoices.ext.pay;
  const text = paymentBlock(i, formatMoney(remainingMinor(i), i.currency), {
    recipient: l.recipient,
    iban: l.iban,
    bic: l.bic,
    reference: l.reference,
    amount: l.amount,
  });
  await getPlatform().clipboard.writeText(text);
  useUiStore.getState().toast(l.copied);
}

export async function copyIban(iban: string): Promise<void> {
  await getPlatform().clipboard.writeText(formatIban(iban));
  useUiStore.getState().toast(tInvoices.ext.pay.ibanCopied);
}

/** Largest file kept with an invoice (the store is on this device only). */
export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;
export const attachmentKey = (invoiceId: string): string => `invoices:${invoiceId}`;
/** PDF and raster photos, listed one by one: `image/*` would offer SVG in the file dialog (see `isInlineImage`). */
export const ATTACHMENT_ACCEPT =
  'application/pdf,image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,image/avif,.pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.heif,.avif';
/** A photo the dialog shows in an <img>. Not SVG: opened on its own (“open image in new tab”) it is a document that runs scripts. */
export const isInlineImage = (mime: string): boolean => {
  const type = mime.split(';')[0]!.trim().toLowerCase();
  return type.startsWith('image/') && type !== 'image/svg+xml';
};
export const isAttachable = (mime: string): boolean =>
  mime === 'application/pdf' || isInlineImage(mime);

/**
 * The file as the browser will open it: always a PDF. The stored note's type says "PDF", but the bytes in the
 * blob store are what opens in the app's origin; packed as `application/pdf` they go to the PDF viewer, never
 * to the HTML or SVG renderer, whatever they really are.
 */
export const asPdf = (blob: Blob): Blob =>
  blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' });
