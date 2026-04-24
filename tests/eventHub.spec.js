const { test, expect } = require("@playwright/test");

// Run these tests in order because they share the same local app/database.
test.describe.configure({ mode: "serial" });

const baseUrl = "http://localhost:3000";

function uniqueText(prefix) {
  return `${prefix} ${Date.now()} ${Math.floor(Math.random() * 10000)}`;
}

async function goHome(page) {
  await page.goto(baseUrl);
}

async function registerUser(page, name, email, password) {
  await page.goto(`${baseUrl}/register`);
  await page.getByLabel(/Full Name/i).fill(name);
  await page.getByLabel(/Email Address/i).fill(email);
  await page.getByLabel(/Password/i).fill(password);
  await page.getByRole("button", { name: /Create Account/i }).click();
}

async function loginUser(page, email, password) {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel(/Email Address/i).fill(email);
  await page.getByLabel(/Password/i).fill(password);
  await page.getByRole("button", { name: /^Log In$/i }).click();
}

async function logoutUser(page) {
  const logoutButton = page.getByRole("button", { name: /Log Out/i });
  if (await logoutButton.isVisible().catch(() => false)) {
    await logoutButton.click();
  }
}

async function adminLogin(page) {
  await page.goto(`${baseUrl}/admin/login`);
  await page
    .getByLabel(/Admin Username/i)
    .fill(process.env.ADMIN_USERNAME || "admin");
  await page
    .getByLabel(/Admin Password/i)
    .fill(process.env.ADMIN_PASSWORD || "admin123");
  await page.getByRole("button", { name: /Sign In/i }).click();
}

async function adminLogout(page) {
  const logoutButton = page.getByRole("button", { name: /Log Out/i });
  if (await logoutButton.isVisible().catch(() => false)) {
    await logoutButton.click();
  }
}

async function createEvent(page, eventData = {}) {
  const event = {
    title: eventData.title || uniqueText("Test Event"),
    date: eventData.date || "2027-11-17",
    location: eventData.location || "Kingston",
    category: eventData.category || "Test",
    image:
      eventData.image ||
      "https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?auto=format&fit=crop&w=1200&q=80",
    description: eventData.description || "Test event description",
    availableSlots: eventData.availableSlots ?? "10",
  };

  await adminLogin(page);
  await page.getByRole("link", { name: /Add Event/i }).click();
  await page.getByLabel(/Event Title/i).fill(event.title);
  await page.getByLabel(/Event Date/i).fill(event.date);
  await page.getByLabel(/Location/i).fill(event.location);
  await page.getByLabel(/Category/i).fill(event.category);
  await page.getByLabel(/Image URL/i).fill(event.image);
  await page.getByLabel(/Description/i).fill(event.description);
  await page.getByLabel(/Available Slots/i).fill(String(event.availableSlots));
  await page.getByRole("button", { name: /Create Event/i }).click();
  await expect(page.getByText(/Event created successfully/i)).toBeVisible();
  return event;
}

async function openEventFromEventsPage(page, eventTitle) {
  await page.goto(`${baseUrl}/events`);
  await page.getByText(eventTitle, { exact: false }).first().click();
}

async function createUserAndLogin(page) {
  const user = {
    name: uniqueText("Test User"),
    email: `testuser${Date.now()}${Math.floor(Math.random() * 10000)}@test.com`,
    password: "Password123",
  };

  await registerUser(page, user.name, user.email, user.password);
  await expect(
    page.getByText(/Your account has been created successfully/i),
  ).toBeVisible();
  return user;
}

async function registerForEvent(page, eventTitle, seatCount) {
  await openEventFromEventsPage(page, eventTitle);
  const registerButton = page
    .getByRole("link", { name: /Register/i })
    .or(page.getByRole("button", { name: /Register/i }));
  await registerButton.first().click();
  await page.getByLabel(/Seat Count/i).fill(String(seatCount));
  await page
    .getByRole("button", { name: /Save|Register|Create|Submit/i })
    .click();
}

test("1001 - User can register with valid information", async ({ page }) => {
  const user = await createUserAndLogin(page);
  await expect(page).toHaveURL(/\/events\/registrations/);
  await expect(
    page.getByText(user.name.split(" ")[0], { exact: false }),
  ).toBeVisible();
});

test("1002 - Register page blocks empty fields", async ({ page }) => {
  await page.goto(`${baseUrl}/register`);
  await page.getByRole("button", { name: /Create Account/i }).click();
  await expect(page.getByLabel(/Full Name/i)).toBeFocused();
});

test("1003 - Register page rejects duplicate email", async ({ page }) => {
  const email = `duplicate${Date.now()}@test.com`;
  await registerUser(page, "Duplicate User", email, "Password123");
  await logoutUser(page);
  await registerUser(page, "Duplicate User Two", email, "Password123");
  await expect(page.getByText(/account already exists/i)).toBeVisible();
});

test("1004 - User can log in with correct credentials", async ({ page }) => {
  const user = await createUserAndLogin(page);
  await logoutUser(page);
  await loginUser(page, user.email, user.password);
  await expect(page.getByText(/You are now logged in/i)).toBeVisible();
});

test("1005 - User login rejects incorrect password", async ({ page }) => {
  const user = await createUserAndLogin(page);
  await logoutUser(page);
  await loginUser(page, user.email, "wrongpassword");
  await expect(
    page.getByText(/Incorrect email address or password/i),
  ).toBeVisible();
});

test("1006 - Admin can log in with correct credentials", async ({ page }) => {
  await adminLogin(page);
  await expect(page).toHaveURL(/\/admin\/events/);
  await expect(
    page.getByRole("heading", { name: /Manage every event/i }),
  ).toBeVisible();
});

test("1007 - Admin login rejects incorrect credentials", async ({ page }) => {
  await page.goto(`${baseUrl}/admin/login`);
  await page.getByLabel(/Admin Username/i).fill("wrongadmin");
  await page.getByLabel(/Admin Password/i).fill("wrongpass");
  await page.getByRole("button", { name: /Sign In/i }).click();
  await expect(page.getByText(/Incorrect username or password/i)).toBeVisible();
});

test("1008 - Events page loads", async ({ page }) => {
  await page.goto(`${baseUrl}/events`);
  await expect(
    page.getByRole("heading", { name: /Explore the full Event Hub lineup/i }),
  ).toBeVisible();
});

test("1009 - Event details page loads from events page", async ({ page }) => {
  const event = await createEvent(page);
  await openEventFromEventsPage(page, event.title);
  await expect(page.getByRole("heading", { name: event.title })).toBeVisible();
});

test("1010 - Admin can create event with valid fields", async ({ page }) => {
  const event = await createEvent(page);
  await expect(page.getByText(event.title)).toBeVisible();
});

test("1011 - Admin create event blocks missing fields", async ({ page }) => {
  await adminLogin(page);
  await page.getByRole("link", { name: /Add Event/i }).click();
  await page.getByLabel(/Event Title/i).fill("Missing Fields Event");
  await page.getByRole("button", { name: /Create Event/i }).click();
  await expect(page.getByLabel(/Location/i)).toBeFocused();
});

test("1012 - Admin can edit existing event", async ({ page }) => {
  const event = await createEvent(page);
  await page.getByRole("button", { name: /Edit/i }).first().click();
  await page.getByLabel(/Event Title/i).fill(`${event.title} Updated`);
  await page.getByRole("button", { name: /Update|Save/i }).click();
  await expect(page.getByText(/Event updated successfully/i)).toBeVisible();
});

test("1013 - Admin can delete an event", async ({ page }) => {
  const event = await createEvent(page);
  await page
    .getByRole("button", { name: /Delete/i })
    .first()
    .click();
  await expect(page.getByText(/Event deleted successfully/i)).toBeVisible();
  await expect(page.getByText(event.title)).not.toBeVisible();
});

test("1014 - User can register for event", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 2);
  await expect(
    page.getByText(/Registration created successfully/i),
  ).toBeVisible();
});

test("1015 - User cannot register for same event twice", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 2);
  await openEventFromEventsPage(page, event.title);
  await expect(page.getByText(/already have/i)).toBeVisible();
});

test("1016 - Registration blocks 0 seats", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await openEventFromEventsPage(page, event.title);
  await page.getByRole("link", { name: /Register/i }).click();
  await page.getByLabel(/Seat Count/i).fill("0");
  await page.getByRole("button", { name: /Register|Save|Submit/i }).click();
  await expect(page.getByLabel(/Seat Count/i)).toBeFocused();
});

test("1017 - Registration blocks 11 seats", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "20" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await openEventFromEventsPage(page, event.title);
  await page.getByRole("link", { name: /Register/i }).click();
  await page.getByLabel(/Seat Count/i).fill("11");
  await page.getByRole("button", { name: /Register|Save|Submit/i }).click();
  await expect(page.getByLabel(/Seat Count/i)).toBeFocused();
});

test("1018 - Registration blocks more seats than available", async ({
  page,
}) => {
  const event = await createEvent(page, { availableSlots: "2" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await openEventFromEventsPage(page, event.title);
  await page.getByRole("link", { name: /Register/i }).click();
  await page.getByLabel(/Seat Count/i).fill("3");
  await page.getByRole("button", { name: /Register|Save|Submit/i }).click();
  await expect(page.getByLabel(/Seat Count/i)).toBeFocused();
});

test("1019 - User can update registration seat count", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 2);
  await page
    .getByRole("link", { name: /Edit Seats/i })
    .or(page.getByRole("button", { name: /Edit Seats/i }))
    .first()
    .click();
  await page.getByLabel(/Seat Count/i).fill("3");
  await page.getByRole("button", { name: /Save Seat Changes/i }).click();
  await expect(
    page.getByText(/Registration updated successfully/i),
  ).toBeVisible();
});

test("1020 - User can remove event from My Events", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 2);
  await page.getByRole("button", { name: /Remove Event/i }).click();
  await expect(page.getByText(/Registration removed/i)).toBeVisible();
});

test("1021 - User route redirects when not logged in", async ({ page }) => {
  await page.goto(`${baseUrl}/events/registrations`);
  await expect(page).toHaveURL(/\/login/);
});

test("1022 - Admin route redirects when not logged in", async ({ page }) => {
  await page.goto(`${baseUrl}/admin/events`);
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("1023 - Invalid event ID shows 404 page", async ({ page }) => {
  await page.goto(`${baseUrl}/events/123`);
  await expect(
    page.getByRole("heading", { name: /That page is not part of Event Hub/i }),
  ).toBeVisible();
});

test("1024 - Invalid route shows 404 page", async ({ page }) => {
  await page.goto(`${baseUrl}/abc123`);
  await expect(
    page.getByRole("heading", { name: /That page is not part of Event Hub/i }),
  ).toBeVisible();
});

test("1025 - Home page loads", async ({ page }) => {
  await goHome(page);
  await expect(page.getByRole("heading", { name: "Event Hub" })).toBeVisible();
});

test("1026 - Browse Events button opens events page", async ({ page }) => {
  await goHome(page);
  await page
    .getByRole("link", { name: /Browse Events/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/events/);
});

test("1027 - Create Account button opens register page", async ({ page }) => {
  await goHome(page);
  await page
    .getByRole("link", { name: /Create.*Account/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/register/);
});

test("1028 - Admin Dashboard button opens admin login page", async ({
  page,
}) => {
  await goHome(page);
  await page.getByRole("link", { name: /Admin Dashboard/i }).click();
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("1029 - Register trims spaces in name", async ({ page }) => {
  const email = `spaces${Date.now()}@test.com`;
  await registerUser(page, "   Space User   ", email, "Password123");
  await expect(
    page.getByText(/Your account has been created successfully/i),
  ).toBeVisible();
});

test("1030 - Register accepts uppercase email", async ({ page }) => {
  const email = `UPPER${Date.now()}@TEST.COM`;
  await registerUser(page, "Upper User", email, "Password123");
  await expect(
    page.getByText(/Your account has been created successfully/i),
  ).toBeVisible();
});

test("1031 - Register blocks invalid email format", async ({ page }) => {
  await page.goto(`${baseUrl}/register`);
  await page.getByLabel(/Full Name/i).fill("Invalid Email User");
  await page.getByLabel(/Email Address/i).fill("not-an-email");
  await page.getByLabel(/Password/i).fill("Password123");
  await page.getByRole("button", { name: /Create Account/i }).click();
  await expect(page.getByLabel(/Email Address/i)).toBeFocused();
});

test("1032 - Register blocks form with only one field", async ({ page }) => {
  await page.goto(`${baseUrl}/register`);
  await page.getByLabel(/Full Name/i).fill("Only Name");
  await page.getByRole("button", { name: /Create Account/i }).click();
  await expect(page.getByLabel(/Email Address/i)).toBeFocused();
});

test("1033 - Login blocks empty email", async ({ page }) => {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel(/Password/i).fill("Password123");
  await page.getByRole("button", { name: /^Log In$/i }).click();
  await expect(page.getByLabel(/Email Address/i)).toBeFocused();
});

test("1034 - Login blocks empty password", async ({ page }) => {
  await page.goto(`${baseUrl}/login`);
  await page.getByLabel(/Email Address/i).fill("test@test.com");
  await page.getByRole("button", { name: /^Log In$/i }).click();
  await expect(page.getByLabel(/Password/i)).toBeFocused();
});

test("1035 - Login blocks both fields empty", async ({ page }) => {
  await page.goto(`${baseUrl}/login`);
  await page.getByRole("button", { name: /^Log In$/i }).click();
  await expect(page.getByLabel(/Email Address/i)).toBeFocused();
});

test("1036 - User can log out", async ({ page }) => {
  await createUserAndLogin(page);
  await logoutUser(page);
  await expect(page).toHaveURL(/\/login/);
});

test("1037 - Logged-in user cannot open register page", async ({ page }) => {
  await createUserAndLogin(page);
  await page.goto(`${baseUrl}/register`);
  await expect(page).toHaveURL(/\/events\/registrations/);
});

test("1038 - Logged-in user cannot open login page", async ({ page }) => {
  await createUserAndLogin(page);
  await page.goto(`${baseUrl}/login`);
  await expect(page).toHaveURL(/\/events\/registrations/);
});

test("1039 - Admin login blocks empty username", async ({ page }) => {
  await page.goto(`${baseUrl}/admin/login`);
  await page.getByLabel(/Admin Password/i).fill("admin123");
  await page.getByRole("button", { name: /Sign In/i }).click();
  await expect(page.getByLabel(/Admin Username/i)).toBeFocused();
});

test("1040 - Admin login blocks empty password", async ({ page }) => {
  await page.goto(`${baseUrl}/admin/login`);
  await page.getByLabel(/Admin Username/i).fill("admin");
  await page.getByRole("button", { name: /Sign In/i }).click();
  await expect(page.getByLabel(/Admin Password/i)).toBeFocused();
});

test("1041 - Admin login blocks both fields empty", async ({ page }) => {
  await page.goto(`${baseUrl}/admin/login`);
  await page.getByRole("button", { name: /Sign In/i }).click();
  await expect(page.getByLabel(/Admin Username/i)).toBeFocused();
});

test("1042 - Admin can log out", async ({ page }) => {
  await adminLogin(page);
  await adminLogout(page);
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("1043 - Logged-in admin cannot open admin login page", async ({
  page,
}) => {
  await adminLogin(page);
  await page.goto(`${baseUrl}/admin/login`);
  await expect(page).toHaveURL(/\/admin\/events/);
});

test("1044 - Admin login rejects normal user credentials", async ({ page }) => {
  const user = await createUserAndLogin(page);
  await logoutUser(page);
  await page.goto(`${baseUrl}/admin/login`);
  await page.getByLabel(/Admin Username/i).fill(user.email);
  await page.getByLabel(/Admin Password/i).fill(user.password);
  await page.getByRole("button", { name: /Sign In/i }).click();
  await expect(page.getByText(/Incorrect username or password/i)).toBeVisible();
});

test("1045 - Admin new event route redirects when not logged in", async ({
  page,
}) => {
  await page.goto(`${baseUrl}/admin/events/new`);
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("1046 - Admin edit event route redirects when not logged in", async ({
  page,
}) => {
  await page.goto(`${baseUrl}/admin/events/507f1f77bcf86cd799439011/edit`);
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("1047 - Admin can create event with 0 available slots", async ({
  page,
}) => {
  const event = await createEvent(page, { availableSlots: "0" });
  await expect(page.getByText(event.title)).toBeVisible();
});

test("1048 - Admin create event blocks negative slots", async ({ page }) => {
  await adminLogin(page);
  await page.getByRole("link", { name: /Add Event/i }).click();
  await page
    .getByLabel(/Event Title/i)
    .fill(uniqueText("Negative Slots Event"));
  await page.getByLabel(/Event Date/i).fill("2027-11-17");
  await page.getByLabel(/Location/i).fill("Kingston");
  await page.getByLabel(/Category/i).fill("Test");
  await page.getByLabel(/Image URL/i).fill("https://example.com/image.jpg");
  await page.getByLabel(/Description/i).fill("Negative slot test");
  await page.getByLabel(/Available Slots/i).fill("-1");
  await page.getByRole("button", { name: /Create Event/i }).click();
  await expect(page.getByLabel(/Available Slots/i)).toBeFocused();
});

test("1049 - Admin can create event with very long title", async ({ page }) => {
  const longTitle = `Long Title ${"A".repeat(120)} ${Date.now()}`;
  const event = await createEvent(page, { title: longTitle });
  await expect(
    page.getByText(longTitle.substring(0, 40), { exact: false }),
  ).toBeVisible();
});

test("1050 - Admin can create event with very long description", async ({
  page,
}) => {
  const longDescription = `Long description ${"B".repeat(500)}`;
  const event = await createEvent(page, { description: longDescription });
  await openEventFromEventsPage(page, event.title);
  await expect(
    page.getByText("Long description", { exact: false }),
  ).toBeVisible();
});

test("1051 - Admin can create event with special characters in title", async ({
  page,
}) => {
  const title = uniqueText("Special !@#$ Event");
  const event = await createEvent(page, { title });
  await expect(page.getByText(event.title)).toBeVisible();
});

test("1052 - Admin can create event with invalid image URL", async ({
  page,
}) => {
  const event = await createEvent(page, { image: "not-a-real-image-url" });
  await expect(page.getByText(event.title)).toBeVisible();
});

test("1053 - Admin can create event with past date", async ({ page }) => {
  const event = await createEvent(page, { date: "2020-01-01" });
  await expect(page.getByText(event.title)).toBeVisible();
});

test("1054 - Admin can edit only event title", async ({ page }) => {
  const event = await createEvent(page);
  await page.getByRole("button", { name: /Edit/i }).first().click();
  const newTitle = `${event.title} Title Only`;
  await page.getByLabel(/Event Title/i).fill(newTitle);
  await page.getByRole("button", { name: /Update|Save/i }).click();
  await expect(page.getByText(newTitle)).toBeVisible();
});

test("1055 - Admin can edit only event date", async ({ page }) => {
  await createEvent(page);
  await page.getByRole("button", { name: /Edit/i }).first().click();
  await page.getByLabel(/Event Date/i).fill("2028-01-01");
  await page.getByRole("button", { name: /Update|Save/i }).click();
  await expect(page.getByText(/Event updated successfully/i)).toBeVisible();
});

test("1056 - Admin can edit available slots", async ({ page }) => {
  await createEvent(page);
  await page.getByRole("button", { name: /Edit/i }).first().click();
  await page.getByLabel(/Available Slots/i).fill("15");
  await page.getByRole("button", { name: /Update|Save/i }).click();
  await expect(page.getByText(/Event updated successfully/i)).toBeVisible();
});

test("1057 - Deleting event with registration removes event", async ({
  page,
}) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 1);
  await adminLogin(page);
  const row = page.getByText(event.title).locator("xpath=ancestor::tr");
  await row.getByRole("button", { name: /Delete/i }).click();
  await expect(page.getByText(/Event deleted successfully/i)).toBeVisible();
});

test("1058 - Full event blocks registration", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "0" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await openEventFromEventsPage(page, event.title);
  await expect(page.getByText(/full|0/i)).toBeVisible();
});

test("1059 - User can register with 1 seat", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 1);
  await expect(
    page.getByText(/Registration created successfully/i),
  ).toBeVisible();
});

test("1060 - User can register with maximum allowed seat count", async ({
  page,
}) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 10);
  await expect(
    page.getByText(/Registration created successfully/i),
  ).toBeVisible();
});

test("1061 - Logged-out user is redirected before registration", async ({
  page,
}) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await page.goto(`${baseUrl}/events`);
  await openEventFromEventsPage(page, event.title);
  await page.getByRole("link", { name: /Log In To Register/i }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("1062 - Available slots decrease after registration", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "5" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 2);
  await openEventFromEventsPage(page, event.title);
  await expect(page.getByText(/Available Slots/i)).toBeVisible();
  await expect(page.getByText("3")).toBeVisible();
});

test("1063 - User can update seats from 3 to 1", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 3);
  await page
    .getByRole("link", { name: /Edit Seats/i })
    .or(page.getByRole("button", { name: /Edit Seats/i }))
    .first()
    .click();
  await page.getByLabel(/Seat Count/i).fill("1");
  await page.getByRole("button", { name: /Save Seat Changes/i }).click();
  await expect(
    page.getByText(/Registration updated successfully/i),
  ).toBeVisible();
});

test("1064 - User can update seats to same current value", async ({ page }) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);
  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 2);
  await page
    .getByRole("link", { name: /Edit Seats/i })
    .or(page.getByRole("button", { name: /Edit Seats/i }))
    .first()
    .click();
  await page.getByLabel(/Seat Count/i).fill("2");
  await page.getByRole("button", { name: /Save Seat Changes/i }).click();
  await expect(
    page.getByText(/Registration updated successfully/i),
  ).toBeVisible();
});

test("1065 - User cannot access another user registration edit page", async ({
  page,
  context,
}) => {
  const event = await createEvent(page, { availableSlots: "10" });
  await adminLogout(page);

  await createUserAndLogin(page);
  await registerForEvent(page, event.title, 1);
  await page
    .getByRole("link", { name: /Edit Seats/i })
    .or(page.getByRole("button", { name: /Edit Seats/i }))
    .first()
    .click();
  const privateEditUrl = page.url();
  await logoutUser(page);

  await createUserAndLogin(page);
  await page.goto(privateEditUrl);
  await expect(page.getByText(/could not be found/i)).toBeVisible();
  await context.clearCookies();
});
