function maskName(name) {
  if (!name) return 'Customer';
  const parts = name.trim().split(/\s+/);
  return parts.map((p) => (p.length > 1 ? `${p[0]}***` : p)).join(' ');
}

function maskPhone(phone) {
  if (!phone || phone.length < 10) return '+91 ****** 0000';
  const last4 = phone.slice(-4);
  return `+91 ****** ${last4}`;
}

export function serializeBookingForRole(booking, role, releaseRecord = null) {
  if (!booking) return null;

  const base = {
    id: booking.id,
    bookingReference: booking.bookingReference,
    status: booking.status,
    propertyType: booking.propertyType,
    planType: booking.planType,
    dispatchType: booking.dispatchType,
    scheduledDate: booking.scheduledDate,
    timeSlot: booking.timeSlot,
    services: booking.services,
    serviceNames: booking.serviceNames,
    subtotalPaise: booking.subtotalPaise,
    discountPaise: booking.discountPaise,
    taxesPaise: booking.taxesPaise,
    totalAmountPaise: booking.totalAmountPaise,
    locality: booking.locality,
    pincode: booking.pincode,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
    workCompletedAt: booking.workCompletedAt || null,
    reviewSubmittedAt: booking.reviewSubmittedAt || null,
    technicianId: booking.technicianId || null,
  };

  if (role === 'WORKER') {
    const isReleased = Boolean(releaseRecord);
    return {
      ...base,
      isContactReleased: isReleased,
      customerName: isReleased ? booking.customerName : maskName(booking.customerName),
      customerPhone: isReleased ? booking.customerPhone : '+91 80 4912 3456 (Ext 81)',
      workAddress: isReleased ? booking.workAddress : `${booking.locality || 'Bengaluru'}, ${booking.pincode}`,
      serviceCoordinates: isReleased ? booking.serviceCoordinates : null,
      // Worker never receives OTP or PIN in API responses
      startOtp: undefined,
      completionPin: undefined,
    };
  }

  if (role === 'CUSTOMER') {
    const hasArrived = ['ARRIVED', 'IN_PROGRESS', 'COMPLETED'].includes(booking.status);
    const hasReviewed = Boolean(booking.reviewSubmittedAt);

    return {
      ...base,
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      workAddress: booking.workAddress,
      serviceCoordinates: booking.serviceCoordinates,
      // Reveal doorstep OTP only once technician has arrived
      startOtp: hasArrived ? booking.startOtpPlain || '4058' : null,
      // Reveal completion PIN only once customer has submitted review
      completionPin: hasReviewed ? booking.completionPinPlain || '1666' : null,
    };
  }

  if (role === 'AGENCY') {
    return {
      ...base,
      isContactReleased: Boolean(releaseRecord),
      customerName: booking.customerName,
      customerPhone: booking.customerPhone,
      workAddress: booking.workAddress,
      serviceCoordinates: booking.serviceCoordinates,
      // Agency never receives customer OTP/PIN in responses
      startOtp: undefined,
      completionPin: undefined,
    };
  }

  // Super-Admin Default: Masked PII (Invariant I-6)
  return {
    ...base,
    isContactReleased: Boolean(releaseRecord),
    customerName: maskName(booking.customerName),
    customerPhone: maskPhone(booking.customerPhone),
    workAddress: `${booking.locality || 'Bengaluru'}, ${booking.pincode}`,
    serviceCoordinates: booking.serviceCoordinates,
    startOtp: undefined,
    completionPin: undefined,
  };
}

