
const MERCHANT_UPI_ID = "deepali.patil151985@okicici";
const MERCHANT_NAME = "Print Scanner";

export function getUPIPaymentLink({ amount, orderId, token }) {
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
        throw new Error("Invalid payment amount.");
    }

    if (!orderId) {
        throw new Error("Order ID is missing.");
    }

    const params = new URLSearchParams({
        pa: MERCHANT_UPI_ID,
        pn: MERCHANT_NAME,
        am: Number(amount).toFixed(2),
        cu: "INR",
        tr: orderId,
        tn: `Print Scanner Order ${token || orderId}`
    });

    return `upi://pay?${params.toString()}`;
}

export function launchUPIPayment({ amount, orderId, token }) {
    const upiLink = getUPIPaymentLink({
        amount,
        orderId,
        token
    });

    window.location.href = upiLink;

    return upiLink;
}

export function getPaymentDetails({ amount, orderId, token }) {
    return {
        upiId: MERCHANT_UPI_ID,
        merchantName: MERCHANT_NAME,
        amount: Number(amount).toFixed(2),
        orderId,
        token: token || "",
        note: `Print Scanner ${token || orderId}`,
        upiLink: getUPIPaymentLink({
            amount,
            orderId,
            token
        })
    };
}
