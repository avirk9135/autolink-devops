"""Shared fixtures: a fresh headless browser for every test."""
import os
from pathlib import Path

import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.chrome.service import Service

BASE_URL = os.environ.get("BASE_URL", "http://localhost:8081").rstrip("/")
SCREENSHOT_DIR = Path(os.environ.get("SCREENSHOT_DIR", "/reports/screenshots"))


@pytest.fixture
def base_url():
    return BASE_URL


@pytest.fixture
def driver(request):
    options = Options()
    for arg in ("--headless=new", "--no-sandbox", "--disable-dev-shm-usage",
                "--disable-gpu", "--window-size=1366,900"):
        options.add_argument(arg)
    # The demo password is a known-breached one; Chrome's warning popup would
    # steal keyboard focus after login.
    options.add_experimental_option("prefs", {
        "credentials_enable_service": False,
        "profile.password_manager_enabled": False,
        "profile.password_manager_leak_detection": False,
    })
    if os.environ.get("CHROME_BIN"):
        options.binary_location = os.environ["CHROME_BIN"]
    driver_path = os.environ.get("CHROMEDRIVER")
    service = Service(driver_path) if driver_path else Service()

    browser = webdriver.Chrome(options=options, service=service)
    browser.set_page_load_timeout(60)
    yield browser

    # Keep a picture of the final page state of each test.
    try:
        SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
        browser.save_screenshot(str(SCREENSHOT_DIR / f"{request.node.name}.png"))
    finally:
        browser.quit()
