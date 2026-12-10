<?php

/**
 * api/bookings.php
 *
 * POST /api/bookings.php              — create a booking (customer only)
 * GET  /api/bookings.php              — list bookings for logged-in customer
 * GET  /api/bookings.php?dealer=1     — list bookings for logged-in dealer's cars
 * PUT  /api/bookings.php?id={id}      — cancel a booking (customer only, own booking)
 */

require_once __DIR__ . '/../db.php';
startSession();

$method = $_SERVER['REQUEST_METHOD'];

match ($method) {
    'GET'  => handleGet(),
    'POST' => handlePost(),
    'PUT'  => handlePut(),
    default => jsonErr('Method not allowed', 405),
};

// ── GET ───────────────────────────────────────────────────────

function handleGet(): void
{
    if (empty($_SESSION['user_id'])) {
        jsonErr('Not logged in.', 401);
    }

    $db = getDB();

    // Dealer: bookings for their fleet
    if (!empty($_GET['dealer'])) {
        if ($_SESSION['user_role'] !== 'dealer') {
            jsonErr('Dealer access only.', 403);
        }

        $stmt = $db->prepare(
            'SELECT b.*, c.name AS car_name, c.price_per_day,
                    u.name AS customer_name, u.email AS customer_email
               FROM bookings b
               JOIN cars  c ON b.car_id      = c.id
               JOIN users u ON b.customer_id = u.id
              WHERE c.dealer_id = ?
              ORDER BY b.created_at DESC'
        );
        $stmt->execute([$_SESSION['user_id']]);
        jsonOk(['bookings' => $stmt->fetchAll()]);
    }

    // Customer: their own bookings
    $stmt = $db->prepare(
        'SELECT b.*, c.name AS car_name, c.category, c.location,
                c.price_per_day, u.name AS dealer_name
           FROM bookings b
           JOIN cars  c ON b.car_id    = c.id
           JOIN users u ON c.dealer_id = u.id
          WHERE b.customer_id = ?
          ORDER BY b.created_at DESC'
    );
    $stmt->execute([$_SESSION['user_id']]);
    jsonOk(['bookings' => $stmt->fetchAll()]);
}

// ── POST (create booking) ─────────────────────────────────────

function handlePost(): void
{
    if (empty($_SESSION['user_id'])) {
        jsonErr('Not logged in.', 401);
    }
    if ($_SESSION['user_role'] !== 'customer') {
        jsonErr('Only customers can make bookings.', 403);
    }

    $body        = json_decode(file_get_contents('php://input'), true) ?? [];
    $car_id      = (int)($body['car_id']      ?? 0);
    $pickup_date = trim($body['pickup_date']  ?? '');
    $rental_days = (int)($body['rental_days'] ?? 0);

    if (!$car_id || !$pickup_date || $rental_days < 1) {
        jsonErr('car_id, pickup_date, and rental_days (≥ 1) are required.');
    }
    if (!strtotime($pickup_date)) {
        jsonErr('Invalid pickup date.');
    }

    $db = getDB();

    // Fetch car and check availability
    $stmt = $db->prepare('SELECT * FROM cars WHERE id = ? LIMIT 1');
    $stmt->execute([$car_id]);
    $car = $stmt->fetch();

    if (!$car) {
        jsonErr('Car not found.', 404);
    }
    if ($car['status'] !== 'active') {
        jsonErr('This car is currently unavailable.');
    }

    $total = round($car['price_per_day'] * $rental_days, 2);

    // Insert booking
    $ins = $db->prepare(
        'INSERT INTO bookings (car_id, customer_id, pickup_date, rental_days, total_cost)
         VALUES (?, ?, ?, ?, ?)'
    );
    $ins->execute([$car_id, $_SESSION['user_id'], $pickup_date, $rental_days, $total]);
    $booking_id = (int) $db->lastInsertId();

    // Mark car as rented
    $db->prepare('UPDATE cars SET status = "rented" WHERE id = ?')->execute([$car_id]);

    jsonOk([
        'booking_id' => $booking_id,
        'total_cost' => $total,
        'message'    => 'Booking confirmed successfully!',
    ]);
}

// ── PUT (cancel booking) ──────────────────────────────────────

function handlePut(): void
{
    if (empty($_SESSION['user_id'])) {
        jsonErr('Not logged in.', 401);
    }

    $id   = (int)($_GET['id'] ?? 0);
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    if (!$id) {
        jsonErr('Booking ID required.');
    }

    $db   = getDB();

    // Verify ownership
    $stmt = $db->prepare('SELECT * FROM bookings WHERE id = ? AND customer_id = ? LIMIT 1');
    $stmt->execute([$id, $_SESSION['user_id']]);
    $booking = $stmt->fetch();

    if (!$booking) {
        jsonErr('Booking not found.', 404);
    }
    if ($booking['status'] === 'cancelled') {
        jsonErr('Booking is already cancelled.');
    }

    // Cancel booking
    $db->prepare('UPDATE bookings SET status = "cancelled" WHERE id = ?')->execute([$id]);

    // Free the car
    $db->prepare('UPDATE cars SET status = "active" WHERE id = ?')->execute([$booking['car_id']]);

    jsonOk(['message' => 'Booking cancelled successfully.']);
}
