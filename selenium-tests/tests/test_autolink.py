"""Functional tests for the deployed AutoLink application."""
import uuid
from datetime import date, timedelta

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select, WebDriverWait

# Demo accounts from database/autolink.sql
PASSWORD = "password"
CUSTOMER = "customer@autolink.com"
DEALER = "dealer@autolink.com"


def wait(driver, seconds=15):
    return WebDriverWait(driver, seconds)


def fill(driver, element_id, value):
    field = wait(driver).until(EC.element_to_be_clickable((By.ID, element_id)))
    field.clear()
    field.send_keys(value)


def login(driver, base_url, email, password):
    driver.get(f"{base_url}/login.html")
    fill(driver, "login-email", email)
    fill(driver, "login-pass", password)
    driver.find_element(By.CSS_SELECTOR, "#login-form .btn-submit").click()


def wait_for_text(driver, locator, text):
    wait(driver).until(EC.text_to_be_present_in_element(locator, text))


def open_home(driver, base_url):
    """Open the home page and wait until the cars have loaded from the API."""
    driver.get(f"{base_url}/index.html")
    wait_for_text(driver, (By.ID, "car-count"), "available")


def car_names(driver):
    """Read all names in one step, as the page may redraw the grid at any time."""
    return driver.execute_script(
        "return [...document.querySelectorAll('#cars-grid .car-name')].map(e => e.textContent)")


def wait_for_scroll_end(driver):
    """Searching scrolls the page smoothly; wait until it has stopped moving."""
    last = []

    def settled(d):
        last.append(d.execute_script("return window.scrollY"))
        return len(last) >= 3 and last[-1] == last[-2] == last[-3]

    WebDriverWait(driver, 15, poll_frequency=0.3).until(settled)


def search_model(driver, model):
    fill(driver, "s-model", model)
    driver.find_element(By.CSS_SELECTOR, ".btn-search").click()


def add_vehicle(driver, base_url, name):
    """Log in as the demo dealer and list a vehicle through the dashboard."""
    login(driver, base_url, DEALER, PASSWORD)
    wait(driver).until(EC.url_contains("dealer-dashboard.html"))
    wait(driver).until(
        EC.presence_of_element_located((By.CSS_SELECTOR, "#dealer-fleet-grid .car-card")))
    driver.find_element(By.CSS_SELECTOR, "button[onclick='openAddModal()']").click()
    fill(driver, "ac-name", name)
    Select(driver.find_element(By.ID, "ac-category")).select_by_visible_text("SUV")
    fill(driver, "ac-year", "2024")
    fill(driver, "ac-location", "Islamabad")
    fill(driver, "ac-price", "150")
    driver.find_element(By.CSS_SELECTOR, "#add-car-form .btn-submit").click()
    wait_for_text(driver, (By.ID, "dealer-fleet-grid"), name)


def test_home_page_lists_cars_from_database(driver, base_url):
    open_home(driver, base_url)
    assert "AutoLink" in driver.title
    assert "Porsche 911" in car_names(driver)


def test_search_filters_cars_by_model(driver, base_url):
    open_home(driver, base_url)
    assert len(car_names(driver)) > 1
    search_model(driver, "Porsche")
    wait(driver).until(lambda d: car_names(d) == ["Porsche 911"])


def test_login_with_wrong_password_is_rejected(driver, base_url):
    login(driver, base_url, CUSTOMER, "wrong-password")
    wait_for_text(driver, (By.ID, "login-form-msg"), "Invalid email or password.")
    assert "login.html" in driver.current_url


def test_new_customer_can_sign_up(driver, base_url):
    driver.get(f"{base_url}/signup.html")
    fill(driver, "signup-name", "Selenium Tester")
    fill(driver, "signup-email", f"selenium-{uuid.uuid4().hex[:8]}@example.com")
    fill(driver, "signup-pass", "test-password-1")
    driver.find_element(By.CSS_SELECTOR, "#signup-form .btn-submit").click()
    wait(driver).until(EC.url_contains("index.html"))
    wait_for_text(driver, (By.ID, "nav-user-label"), "Hi, Selenium")


def test_dashboard_redirects_visitors_to_login(driver, base_url):
    driver.get(f"{base_url}/dealer-dashboard.html")
    wait(driver).until(EC.url_contains("login.html"))


def test_dealer_can_add_vehicle(driver, base_url):
    name = f"Test Car {uuid.uuid4().hex[:6]}"
    add_vehicle(driver, base_url, name)
    open_home(driver, base_url)
    assert name in car_names(driver)


def test_customer_can_book_car(driver, base_url):
    name = f"Book Car {uuid.uuid4().hex[:6]}"
    add_vehicle(driver, base_url, name)
    wait(driver).until(EC.element_to_be_clickable((By.ID, "nav-logout"))).click()
    wait(driver).until(EC.url_contains("index.html"))

    login(driver, base_url, CUSTOMER, PASSWORD)
    wait(driver).until(EC.url_contains("index.html"))
    wait_for_text(driver, (By.ID, "nav-user-label"), "Hi, Sara")
    wait_for_text(driver, (By.ID, "car-count"), "available")
    search_model(driver, name)
    wait(driver).until(lambda d: car_names(d) == [name])
    wait_for_scroll_end(driver)
    driver.find_element(By.CSS_SELECTOR, "#cars-grid .car-card").click()
    wait_for_text(driver, (By.ID, "modal-car-name"), name)

    pickup = (date.today() + timedelta(days=7)).isoformat()
    driver.execute_script("document.getElementById('pickup-date').value = arguments[0]", pickup)
    fill(driver, "rental-days", "3")
    wait_for_text(driver, (By.ID, "modal-total-cost"), "$450")
    driver.find_element(By.CSS_SELECTOR, ".btn-confirm").click()

    alert = wait(driver).until(EC.alert_is_present())
    assert "Booking confirmed" in alert.text
    alert.accept()

    # A booked car must no longer be offered.
    open_home(driver, base_url)
    assert name not in car_names(driver)
