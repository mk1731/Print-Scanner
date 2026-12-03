
import { auth } from "../config/firebase-config.js";

import {
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";

const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");

const loginForm = document.getElementById("loginForm");
const loginButton = document.getElementById("loginButton");
const loginError = document.getElementById("loginError");

const logoutButton = document.getElementById("logoutButton");

function showLogin() {
    loginSection.hidden = false;
    dashboardSection.hidden = true;
    logoutButton.hidden = true;
}

function showDashboard() {
    loginSection.hidden = true;
    dashboardSection.hidden = false;
    logoutButton.hidden = false;
}

// Check Firebase authentication state
onAuthStateChanged(auth, (user) => {
if (
    user &&
    !user.isAnonymous &&
    user.email &&
    user.uid === "IrbnxMTJuqh1OxBfZJeVXx6tSOu2"
) {        showDashboard();
    } else {
        showLogin();
    }
});

// Operator login
loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("operatorEmail").value.trim();
    const password = document.getElementById("operatorPassword").value;

    loginError.hidden = true;
    loginButton.disabled = true;
    loginButton.textContent = "Signing in...";

    try {
        await signInWithEmailAndPassword(auth, email, password);

        loginForm.reset();

    } catch (error) {
        console.error("Login error:", error);

        loginError.textContent =
            error.code === "auth/invalid-credential"
                ? "Incorrect email or password."
                : error.message;

        loginError.hidden = false;

    } finally {
        loginButton.disabled = false;
        loginButton.textContent = "Sign in";
    }
});

// Operator logout
logoutButton.addEventListener("click", async () => {
    try {
        await signOut(auth);
        showLogin();
    } catch (error) {
        console.error("Logout error:", error);
        alert("Unable to log out. Please try again.");
    }
});
