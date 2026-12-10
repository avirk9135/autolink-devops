<?php

/**
 * api/cars.php
 *
 * GET    /api/cars.php                   — all active cars (with optional filters)
 * GET    /api/cars.php?dealer=1          — cars owned by the logged-in dealer
 * POST   /api/cars.php                   — add a new car  (dealer only)
 * PUT    /api/cars.php?id={id}           — update a car   (dealer only, owns it)
 * DELETE /api/cars.php?id={id}           — delete a car   (dealer only, owns it)
 *
 * Query filters (GET all):  location, model (name search), max_price
 */

require_once __DIR__ . '/../db.php';
startSession();

$method = $_SERVER['REQUEST_METHOD'];

match ($method) {
    'GET'    => handleGet(),
    'POST'   => handlePost(),
    'PUT'    => handlePut(),
    'DELETE' => handleDelete(),
    default  => jsonErr('Method not allowed', 405),
};

// ── GET ───────────────────────────────────────────────────────

function handleGet(): void
{
    $db = getDB();

    // Dealer view: their own cars
    if (!empty($_GET['dealer'])) {
        requireRole('dealer');
        $stmt = $db->prepare(
            'SELECT c.*, u.name AS dealer_name
               FROM cars c
               JOIN users u ON c.dealer_id = u.id
              WHERE c.dealer_id = ?
              ORDER BY c.created_at DESC'
        );
        $stmt->execute([$_SESSION['user_id']]);
        jsonOk(['cars' => $stmt->fetchAll()]);
    }

    // Single car by ID  —  GET /api/cars.php?id=3
    if (!empty($_GET['id'])) {
        $stmt = $db->prepare(
            'SELECT c.*, u.name AS dealer_name
               FROM cars c JOIN users u ON c.dealer_id = u.id
              WHERE c.id = ? LIMIT 1'
        );
        $stmt->execute([(int) $_GET['id']]);
        $car = $stmt->fetch();
        if (!$car) {
            jsonErr('Car not found.', 404);
        }
        jsonOk(['car' => $car]);
    }

    // Public view: all active cars, with optional filters
    $sql    = 'SELECT c.*, u.name AS dealer_name
                 FROM cars c
                 JOIN users u ON c.dealer_id = u.id
                WHERE c.status = "active"';
    $params = [];

    if (!empty($_GET['location'])) {
        $sql .= ' AND c.location LIKE ?';
        $params[] = '%' . $_GET['location'] . '%';
    }
    if (!empty($_GET['model'])) {
        $sql .= ' AND c.name LIKE ?';
        $params[] = '%' . $_GET['model'] . '%';
    }
    if (!empty($_GET['max_price']) && is_numeric($_GET['max_price'])) {
        $sql .= ' AND c.price_per_day <= ?';
        $params[] = (float) $_GET['max_price'];
    }

    $sql .= ' ORDER BY c.created_at DESC';

    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    jsonOk(['cars' => $stmt->fetchAll()]);
}

// ── POST (add car) ────────────────────────────────────────────

function handlePost(): void
{
    requireRole('dealer');

    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    $name         = trim($body['name']         ?? '');
    $category     = trim($body['category']     ?? '');
    $year         = (int)($body['year']         ?? 0);
    $transmission = trim($body['transmission'] ?? 'Automatic');
    $location     = trim($body['location']     ?? '');
    $price        = (float)($body['price_per_day'] ?? 0);

    if (!$name || !$category || !$year || !$location || $price <= 0) {
        jsonErr('All car fields are required and price must be > 0.');
    }
    if (!in_array($transmission, ['Automatic', 'Manual'])) {
        jsonErr('Transmission must be Automatic or Manual.');
    }

    $db   = getDB();
    $stmt = $db->prepare(
        'INSERT INTO cars (dealer_id, name, category, year, transmission, location, price_per_day)
         VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    $stmt->execute([
        $_SESSION['user_id'], $name, $category, $year, $transmission, $location, $price
    ]);

    $id = (int) $db->lastInsertId();
    jsonOk(['car_id' => $id, 'message' => 'Car added successfully.']);
}

// ── PUT (update car) ──────────────────────────────────────────

function handlePut(): void
{
    requireRole('dealer');

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonErr('Car ID required.');
    }

    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    // Build SET clause dynamically from provided fields
    $allowed = ['name','category','year','transmission','location','price_per_day','status'];
    $sets    = [];
    $params  = [];

    foreach ($allowed as $field) {
        if (array_key_exists($field, $body)) {
            $sets[]   = "$field = ?";
            $params[] = $body[$field];
        }
    }
    if (empty($sets)) {
        jsonErr('No fields to update.');
    }

    $params[] = $id;
    $params[] = $_SESSION['user_id'];

    $db   = getDB();
    $stmt = $db->prepare(
        'UPDATE cars SET ' . implode(', ', $sets) .
        ' WHERE id = ? AND dealer_id = ?'
    );
    $stmt->execute($params);

    if ($stmt->rowCount() === 0) {
        jsonErr('Car not found or you do not own this car.', 403);
    }
    jsonOk(['message' => 'Car updated successfully.']);
}

// ── DELETE ────────────────────────────────────────────────────

function handleDelete(): void
{
    requireRole('dealer');

    $id = (int)($_GET['id'] ?? 0);
    if (!$id) {
        jsonErr('Car ID required.');
    }

    $db   = getDB();
    $stmt = $db->prepare('DELETE FROM cars WHERE id = ? AND dealer_id = ?');
    $stmt->execute([$id, $_SESSION['user_id']]);

    if ($stmt->rowCount() === 0) {
        jsonErr('Car not found or you do not own this car.', 403);
    }
    jsonOk(['message' => 'Car deleted successfully.']);
}

// ── Auth helper ───────────────────────────────────────────────

function requireRole(string $role): void
{
    if (empty($_SESSION['user_id'])) {
        jsonErr('You must be logged in.', 401);
    }
    if ($_SESSION['user_role'] !== $role) {
        jsonErr("Access denied. '$role' role required.", 403);
    }
}
