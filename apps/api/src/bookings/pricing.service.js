import { calculateMultiServicePrice } from '@pest-free/shared-utils';

let referenceCounter = 1000;

export function generateBookingReference() {
  const year = new Date().getFullYear();
  referenceCounter += 1;
  const seq = String(referenceCounter).padStart(5, '0');
  return `EHC-${year}-${seq}`;
}

export function calculateServerPrice({
  pestTypes,
  propertySize = '2bhk',
  treatmentPlan = 'standard',
  dispatchMode = 'standard',
  catalog = [],
}) {
  const result = calculateMultiServicePrice(
    pestTypes,
    propertySize,
    treatmentPlan,
    dispatchMode,
    catalog
  );

  const subtotalPaise = Math.round(result.subtotal * 100);
  const discountPaise = Math.round(((result.bundleDiscount || 0) + (result.offerDiscount || 0)) * 100);
  const taxesPaise = Math.round(result.gst * 100);
  const totalAmountPaise = Math.round(result.total * 100);
  const payableNowPaise = Math.round(result.payableNow * 100);

  return {
    subtotalPaise,
    discountPaise,
    taxesPaise,
    totalAmountPaise,
    payableNowPaise,
    breakdown: result,
  };
}

