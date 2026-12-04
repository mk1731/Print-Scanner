const MERCHANT_UPI_ID = "deepalipatil1985@okicici";
const MERCHANT_NAME = "Xerox Scanner";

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
        tn: `Xerox Order ${token || orderId}`
    });

    return `upi://pay?${params.toString()}`;
}

export function launchUPIPayment({ amount, orderId, token }) {
    const upiLink = getUPIPaymentLink({
        amount,
        orderId,
        token
    });

    console.log("UPI payment link generated:", upiLink);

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
        note: `Xerox Order ${token || orderId}`,
        upiLink: getUPIPaymentLink({
            amount,
            orderId,
            token
        })
    };
}