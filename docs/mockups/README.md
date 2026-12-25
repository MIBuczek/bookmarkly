# Bookmarkly UI mockups

These are static, high-fidelity mockups of the current mobile experience, built from the app's design tokens and sample data. They are not simulator screenshots.

| File            | Screen                                                                                   |
| --------------- | ---------------------------------------------------------------------------------------- |
| `dashboard.png` | Signed-in dashboard with unread links, tags, search, and the add-link action             |
| `details.png`   | Link details with metadata, tags, personal comment, read state, and actions              |
| `settings.png`  | Profile, avatar, notification/appearance/language/storage settings, and logout           |
| `admin.png`     | Admin console concept with workspace metrics, users, moderation queue, and system health |

## Important

The admin console is a **product concept**. The current app has one user role and no admin screens, admin API, or role-based authorization. Do not present the admin mockup as shipped functionality.

## Regenerating

The HTML files use `mockups.css` and are rendered with headless Chromium:

```bash
for screen in dashboard details settings admin; do
  chromium --headless=new --no-sandbox --disable-gpu --hide-scrollbars \
    --force-device-scale-factor=2 --window-size=430,932 \
    --virtual-time-budget=1500 \
    --screenshot="docs/mockups/${screen}.png" \
    "file://$PWD/docs/mockups/${screen}.html"
done
```

Edit the HTML/CSS and rerun the command after UI or design-token changes.
