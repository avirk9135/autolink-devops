<?php

/**
 * api/auth.php
 * Actions: login | signup | logout | check
 *
 * POST /api/auth.php?action=login   { email, password }
 * POST /api/auth.php?action=signup  { name, email, password, role, dealer_address?, dealer_iban? }
 * POST /api/auth.php?action=logout
 * GET  /api/auth.php?action=check
 */

require_once __DIR__ . '/../db.php';
startSession();

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

// ── Parse JSON body once ──────────────────────────────────────
$body = [];
if (in_array($method, ['POST', 'PUT'])) {
    $raw = file_get_contents('php://input');
    $body = json_decode($raw, true) ?? [];
}

// ── Route ─────────────────────────────────────────────────────
match ($action) {
    'login'  => handleLogin($body),
    'signup' => handleSignup($body),
    'logout' => handleLogout(),
    'check'  => handleCheck(),
    default  => jsonErr('Unknown action', 404),
};

// ── Handlers ──────────────────────────────────────────────────

function handleLogin(array $body): void
{
    $email    = trim($body['email']    ?? '');
    $password = trim($body['password'] ?? '');

    if (!$email || !$password) {
        jsonErr('Email and password are required.');
    }

    $db   = getDB();
    $stmt = $db->prepare('SELECT * FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password'])) {
        jsonErr('Invalid email or password.', 401);
    }

    // Store in session
    $_SESSION['user_id']   = $user['id'];
    $_SESSION['user_name'] = $user['name'];
    $_SESSION['user_role'] = $user['role'];

    jsonOk([
        'user' => [
            'id'   => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'],
        ]
    ]);
}

function handleSignup(array $body): void
{
    $name     = trim($body['name']     ?? '');
    $email    = trim($body['email']    ?? '');
    $password = trim($body['password'] ?? '');
    $role     = trim($body['role']     ?? 'customer');

    // Basic validation
    if (!$name || !$email || !$password) {
        jsonErr('Name, email, and password are required.');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonErr('Invalid email address.');
    }
    if (strlen($password) < 6) {
        jsonErr('Password must be at least 6 characters.');
    }
    if (!in_array($role, ['customer', 'dealer'])) {
        jsonErr('Invalid role.');
    }

    $dealer_address = null;
    $dealer_iban    = null;

    if ($role === 'dealer') {
        $dealer_address = trim($body['dealer_address'] ?? '');
        $dealer_iban    = trim($body['dealer_iban']    ?? '');
        if (!$dealer_address || !$dealer_iban) {
            jsonErr('Dealership address and IBAN are required for dealer accounts.');
        }
    }

    $db = getDB();

    // Check duplicate email
    $check = $db->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
    $check->execute([$email]);
    if ($check->fetch()) {
        jsonErr('An account with this email already exists.', 409);
    }

    $hash = password_hash($password, PASSWORD_BCRYPT);

    $stmt = $db->prepare(
        'INSERT INTO users (name, email, password, role, dealer_address, dealer_iban)
         VALUES (?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([$name, $email, $hash, $role, $dealer_address, $dealer_iban]);
    $userId = (int) $db->lastInsertId();

    // Auto-login after signup
    $_SESSION['user_id']   = $userId;
    $_SESSION['user_name'] = $name;
    $_SESSION['user_role'] = $role;

    jsonOk([
        'user' => [
            'id'   => $userId,
            'name' => $name,
            'email' => $email,
            'role' => $role,
        ]
    ]);
}

function handleLogout(): void
{
    session_destroy();
    jsonOk(['message' => 'Logged out successfully.']);
}

function handleCheck(): void
{
    if (!empty($_SESSION['user_id'])) {
        $db   = getDB();
        $stmt = $db->prepare('SELECT id, name, email, role FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$_SESSION['user_id']]);
        $user = $stmt->fetch();
        if ($user) {
            jsonOk(['loggedIn' => true, 'user' => $user]);
        }
    }
    jsonOk(['loggedIn' => false]);
}
