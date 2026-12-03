
const today = new Date();

document.getElementById("todayDate").textContent =
    today.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });

// DEMO DATA — Firebase integration will replace this later
const orders = [
    {
        id: "04/021",
        name: "Rahul Sharma",
        amount: 80,
        pages: 40,
        sets: 2,
        type: "B&W",
        status: "pending"
    },
    {
        id: "04/022",
        name: "Aarav Patel",
        amount: 120,
        pages: 60,
        sets: 5,
        type: "Colour",
        status: "verified"
    },
    {
        id: "04/023",
        name: "Priya Shah",
        amount: 60,
        pages: 30,
        sets: 3,
        type: "B&W",
        status: "printing"
    },
    {
        id: "04/024",
        name: "Karan Mehta",
        amount: 100,
        pages: 50,
        sets: 2,
        type: "B&W",
        status: "completed"
    }
];

let currentFilter = "all";

const ordersList = document.getElementById("ordersList");
const emptyState = document.getElementById("emptyState");

function updateStatistics() {

    document.getElementById("totalOrders").textContent =
        orders.length;

    document.getElementById("pendingOrders").textContent =
        orders.filter(o => o.status === "pending").length;

    document.getElementById("printingOrders").textContent =
        orders.filter(o => o.status === "printing").length;

    document.getElementById("completedOrders").textContent =
        orders.filter(o => o.status === "completed").length;
}

function getStatusLabel(status) {
    const labels = {
        pending: "Payment pending",
        verified: "Payment verified",
        printing: "Printing",
        completed: "Completed"
    };

    return labels[status];
}

function getActionButtons(order) {

    if (order.status === "pending") {
        return `
            <button class="order-action-btn"
                onclick="verifyPayment('${order.id}')">
                Verify payment
            </button>
        `;
    }

    if (order.status === "verified") {
        return `
            <button class="order-action-btn secondary" disabled
                title="Available after PDF storage integration">
                PDF not connected
            </button>
            <button class="order-action-btn"
                onclick="startPrinting('${order.id}')">
                Start printing
            </button>
        `;
    }

    if (order.status === "printing") {
        return `
            <button class="order-action-btn"
                onclick="completeOrder('${order.id}')">
                Mark completed
            </button>
        `;
    }

    return `
        <button class="order-action-btn secondary" disabled>
            Order completed
        </button>
    `;
}

function renderOrders() {

    const filteredOrders = orders.filter(order =>
        currentFilter === "all" ||
        order.status === currentFilter
    );

    ordersList.innerHTML = "";

    emptyState.hidden = filteredOrders.length !== 0;

    filteredOrders.forEach(order => {

        const card = document.createElement("article");
        card.className = "order-card";

        card.innerHTML = `
            <div class="order-main">

                <div class="order-topline">
                    <span class="order-token">
                        ${order.id}
                    </span>

                    <span class="order-status status-${order.status}">
                        ${getStatusLabel(order.status)}
                    </span>
                </div>

                <h3 class="order-customer">
                    ${escapeHTML(order.name)}
                </h3>

                <div class="order-meta">
                    <span>${order.pages} print pages</span>
                    <span>${order.sets} total sets</span>
                    <span>${order.type}</span>
                </div>

                <div class="order-amount">
                    ₹${order.amount.toFixed(2)}
                </div>

            </div>

            <div class="order-actions">
                ${getActionButtons(order)}
            </div>
        `;

        ordersList.appendChild(card);
    });

    updateStatistics();
}

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}

// Manual verification demo

function verifyPayment(orderId) {

    const order = orders.find(o => o.id === orderId);

    if (!order || order.status !== "pending") return;

    const confirmed = confirm(
        `PAYMENT VERIFICATION\n\n` +
        `Order ID: ${order.id}\n` +
        `Expected Amount: ₹${order.amount}\n\n` +
        `Have you checked your actual UPI/Bank account ` +
        `and confirmed that ₹${order.amount} has been received?`
    );

    if (!confirmed) return;

    order.status = "verified";

    alert(
        `Payment verified successfully!\n\n` +
        `Order: ${order.id}\n` +
        `Amount: ₹${order.amount}`
    );

    renderOrders();
}


function startPrinting(orderId) {

    const order = orders.find(o => o.id === orderId);

    if (!order || order.status !== "verified") return;

    if (!confirm(`Start printing order ${order.id}?`)) return;

    order.status = "printing";

    renderOrders();
}

function completeOrder(orderId) {

    const order = orders.find(o => o.id === orderId);

    if (!order || order.status !== "printing") return;

    if (!confirm(`Confirm that order ${order.id} has been printed and handed over?`)) return;

    order.status = "completed";

    renderOrders();
}

// Filter buttons
document.querySelectorAll(".filter-btn").forEach(button => {

    button.addEventListener("click", () => {

        document.querySelectorAll(".filter-btn").forEach(btn =>
            btn.classList.remove("active")
        );

        button.classList.add("active");

        currentFilter = button.dataset.filter;

        renderOrders();
    });
});

// Refresh
document.getElementById("refreshOrders").addEventListener(
    "click",
    renderOrders
);

renderOrders();
