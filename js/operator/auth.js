
import { auth } from "../config/firebase-config.js";

import {
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

// DOM elements
const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");

const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const loginError = document.getElementById("loginError");

const logoutButton = document.getElementById("logoutButton");

// Authorized operator UID
const OPERATOR_UID = "IrbnxMTJuqh1OxBfZJeVXx6tSOu2";

// Show login screen
function showLogin() {
    loginSection.hidden = false;
    dashboardSection.hidden = true;
    logoutButton.hidden = true;
}

// Show operator dashboard
function showDashboard() {
    loginSection.hidden = true;
    dashboardSection.hidden = false;
    logoutButton.hidden = false;
}

// Display login error
function showLoginError(message) {
    loginError.textContent = message;
    loginError.hidden = false;
}

// Monitor authentication state
onAuthStateChanged(auth, async (user) => {
    if (
        user &&
        !user.isAnonymous &&
        user.email &&
        user.uid === OPERATOR_UID
    ) {
        showDashboard();
        return;
    }

    showLogin();

    // Sign out any unauthorized authenticated account
    if (user) {
        try {
            await signOut(auth);
            showLoginError("This account is not authorized as an operator.");
        } catch (error) {
            console.error("Unauthorized sign-out error:", error);
        }
    }
});

// Operator login
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document
        .getElementById("operatorEmail")
        .value.trim();

    const password = document
        .getElementById("operatorPassword")
        .value;

    loginError.hidden = true;
    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";

    try {
        const result = await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

        // Verify operator UID
        if (result.user.uid !== OPERATOR_UID) {
            await signOut(auth);
            throw new Error("This account is not authorized as an operator.");
        }

        loginForm.reset();

    } catch (error) {
        console.error("Login error:", error);

        if (error.code === "auth/invalid-credential") {
            showLoginError("Incorrect email or password.");
        } else {
            showLoginError(error.message || "Unable to sign in.");
        }

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Sign in";
    }
});

// Operator logout
logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;

    try {
        await signOut(auth);
        showLogin();

    } catch (error) {
        console.error("Logout error:", error);
        alert("Unable to log out. Please try again.");

    } finally {
        logoutButton.disabled = false;
    }
});
