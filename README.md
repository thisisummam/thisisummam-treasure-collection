# thisisummam — treasure collection

A personal shelf of websites. The page is a game-style picker: three cards on a wide screen, the chosen one in the center, the description underneath. Only the center card opens a site (in a new tab).

## Add a website

1. Put an icon in [`public/assets/icons/`](public/assets/icons/). PNG, SVG, JPG, JPEG, and WebP all work. Square images look best. The card keeps the original aspect ratio.
2. Add an object to [`public/data/websites.json`](public/data/websites.json):

```json
{
  "id": "my-site",
  "name": "My Site",
  "description": "One or two sentences about what it is.",
  "url": "https://example.com",
  "icon": "assets/icons/my-site.png"
}
```

3. Save and publish. The new card appears on its own. You do not need to edit the page code.

`id` can be any short unique string. `description` can be an empty string. `url` should be an `http` or `https` link.

## Edit or remove a website

- To edit, change that object's fields. Replace the icon file if the picture should change (keep the same path, or update `icon`).
- To remove, delete that object from the list. Leave the JSON as a valid array.

The five entries already in the file are starters. Replace them with your own sites.

## Social links

Edit [`public/data/social-links.json`](public/data/social-links.json):

```json
{
  "instagram": "https://instagram.com/yourusername",
  "tiktok": "https://www.tiktok.com/@yourusername",
  "github": "https://github.com/yourusername",
  "email": "mailto:you@example.com"
}
```

Instagram, TikTok, and GitHub open in a new tab. E-mail uses a `mailto:` link. Leave a value empty if you do not want that button to go anywhere yet.

## Using the page

- Desktop: the arrows, or the left and right arrow keys.
- Phone: swipe sideways on the cards. A short drag will not change the card, so the page can still scroll.
- The shelf loops. After the last card, the next one is the first.
- The center card is the only one that opens. Click or press Enter while it is focused.
- The moon and sun switch the dark and light themes. The choice is remembered in this browser.

## If something looks wrong

- The page says the collection could not be loaded: `websites.json` is missing or is not valid JSON.
- A card shows a letter instead of an icon: the icon path is wrong, or the file failed to load. Fix `icon` or add the file.
- A card will not open: `url` is empty or is not an `http` / `https` link.
- Social buttons look faded: that link is missing or not a valid URL.
