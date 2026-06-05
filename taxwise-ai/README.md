# TaxWise AI

An AI-powered CPA assistant for personal and small business taxes.  
Built with **React + Vite + Tailwind CSS**, powered by the **Claude API**.  
All tax data stays in your browser's localStorage — nothing is sent to any server except the Claude API when you use the chat assistant.

---

## Tech Stack

| Layer | Technology |
|---|---|
| UI framework | React 19 + Vite |
| Styling | Tailwind CSS v4 |
| AI | Anthropic Claude (via `@anthropic-ai/sdk`) |
| PDF export | jsPDF |
| Icons | lucide-react |
| Storage | localStorage (client-side only) |

---

## Getting Started (Local Dev)

```bash
# 1. Enter the project directory
cd taxwise-ai

# 2. Install dependencies
npm install

# 3. Set up your API key
cp .env.example .env
# Edit .env and set VITE_ANTHROPIC_API_KEY=sk-ant-...

# 4. Start the dev server
npm run dev
```

Open http://localhost:5173 in your browser.

---

## Deploying to a Raspberry Pi (Local Network)

### Prerequisites on the Pi

```bash
# Install Node.js 20 LTS
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install nginx to serve the built files
sudo apt-get install -y nginx
```

### Build and Deploy

```bash
# On your development machine — build the production bundle
VITE_ANTHROPIC_API_KEY=sk-ant-... npm run build

# Copy dist/ to the Pi
rsync -avz dist/ pi@<PI_IP>:/var/www/taxwise-ai/
```

### Nginx Configuration

Create `/etc/nginx/sites-available/taxwise-ai`:

```nginx
server {
    listen 80;
    server_name _;

    root /var/www/taxwise-ai;
    index index.html;

    # Required for React SPA client-side routing
    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/taxwise-ai /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Open `http://<PI_IP>` on any device on your local network.

### Environment Variable Note

`VITE_ANTHROPIC_API_KEY` is baked into the bundle at build time. Because this app runs on a **private local network only**, this is acceptable. Do **not** expose the Pi to the public internet with a real API key embedded.

### Auto-deploy on Git Push (optional)

```bash
# On the Pi — create a bare repo with a post-receive hook
mkdir -p ~/repos/taxwise-ai.git && cd ~/repos/taxwise-ai.git
git init --bare

cat > hooks/post-receive << 'EOF'
#!/bin/bash
set -e
WORK_DIR=$(mktemp -d)
git --work-tree="$WORK_DIR" checkout -f
cd "$WORK_DIR/taxwise-ai"
npm ci
VITE_ANTHROPIC_API_KEY=$(cat /home/pi/.taxwise_api_key) npm run build
rsync -a --delete dist/ /var/www/taxwise-ai/
rm -rf "$WORK_DIR"
echo "Deployed successfully."
EOF
chmod +x hooks/post-receive
```

On your dev machine:

```bash
git remote add pi pi@<PI_IP>:~/repos/taxwise-ai.git
git push pi main
```

---

## Project Structure

```
taxwise-ai/
├── public/
├── src/
│   ├── components/
│   │   ├── Sidebar.jsx        # Navigation sidebar
│   │   └── ChatPanel.jsx      # AI chat interface
│   ├── pages/
│   │   └── Dashboard.jsx      # Home / quick-action dashboard
│   ├── hooks/
│   │   ├── useClaude.js       # Claude API integration
│   │   └── useLocalStorage.js
│   ├── utils/
│   │   └── pdfExport.js       # jsPDF helpers
│   ├── App.jsx
│   ├── main.jsx
│   └── index.css              # Tailwind v4 entry
├── .env.example
├── .gitignore
├── vite.config.js
└── package.json
```

---

## Privacy

- Tax data (chat history, form inputs) is stored **only** in `localStorage` on the device running the browser.
- The only external network call is to `api.anthropic.com` when the chat assistant is used.
- No analytics, no tracking, no accounts.
