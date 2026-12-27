# Installing Backboard

When a user provides this URL, confirm whether they want to install it or just inspect it. Do not deploy based on a URL alone. Read README.md and LICENSE before executing any installer.

1. Use the user's requested account and scope. Explain that a GitHub fork is public and that cloud setup creates a Worker and a SQLite-backed Durable Object in their Cloudflare account. Check the active GitHub and Cloudflare accounts. Never print tokens, private files, login links or OAuth codes.
2. Ask about optional anonymous statistics only if the user has not decided yet. Omitting the flag keeps installation identical. No account name, URL, document or access key is included. GitHub counts requests for the release file separately.
3. Fetch install.mjs from the official release tag in the README, inspect it and run the documented command from a fresh parent folder. Add --fork only with approval for a public fork, --stats only with opt-in, and --no-open on a remote terminal. Keep credentials out of shell history. Never switch global identities. If an existing fork has changes, preserve them and use the checkout instructions.
4. Check /health and confirm that /api/boards and /mcp return 401 without credentials. Report the workspace URL, MCP URL, local folder and statistics outcome if enabled. Reopen with node setup.mjs open-cloud. Avoid sharing any value under .private.
5. After a successful install you may ask once whether the user would like to star the upstream project. A star is optional and has no effect on any feature. Never star automatically.
