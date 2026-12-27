"use client";
import { Guide } from "./ui";

/* Step-by-step help shown above each group of keys in Settings. */
export const SETUP_GUIDES: Record<string, React.ReactNode> = {
  "Google (YouTube + Drive)": (
    <Guide title="How to get the Google keys (about 10 minutes)">
      <ol>
        <li>Open <a href="https://console.cloud.google.com" target="_blank" rel="noreferrer">console.cloud.google.com</a> with the Gmail that owns your YouTube channel. Create a new project.</li>
        <li>Turn on two APIs: <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">YouTube Data API v3</a> and <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer">Google Drive API</a> → <b>Enable</b>.</li>
        <li>Go to <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer">Google Auth Platform</a> → Get started → app name, your email, Audience <b>External</b> → Create. Then <b>Audience → Publish app</b> so it says <b>In production</b> (otherwise the login stops working after 7 days).</li>
        <li><b>Clients → Create client → Desktop app</b>. Copy the <b>Client ID</b> (ends with <code>.apps.googleusercontent.com</code>) and the <b>Client secret</b> (starts with <code>GOCSPX-</code>) into the boxes below.</li>
        <li><b>Refresh token</b> (starts with <code>1//</code>): ask the admin, or use the Support chat. It is made once by signing in with Google.</li>
        <li><b>Drive folder ID</b>: make a folder in Google Drive (e.g. <code>Duniya_Diaries</code>), open it and paste the whole link from the address bar. The app keeps only the ID.</li>
      </ol>
    </Guide>
  ),
  "Meta (Facebook + Instagram)": (
    <Guide title="How to get the Facebook token and Page ID (about 15 minutes)">
      <ol>
        <li>Open <a href="https://business.facebook.com" target="_blank" rel="noreferrer">business.facebook.com</a> → create a business portfolio → <b>Settings → Accounts → Pages → Add</b> your Page.</li>
        <li>Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">developers.facebook.com</a> → <b>Create app</b> → use case <b>Other</b> → type <b>Business</b> → pick your business. In <b>App settings → Basic</b> add a privacy policy link, then switch the app to <b>Live</b>.</li>
        <li>Back in Business settings → <b>Accounts → Apps → Add</b> → connect your app ID.</li>
        <li><b>Users → System users → Add</b> (role Admin) → <b>Assign assets</b>: your Page (full control) and your app (full control).</li>
        <li><b>Generate token</b> → your app → expiry <b>Never</b> → tick <code>pages_show_list</code>, <code>pages_read_engagement</code>, <code>pages_manage_posts</code> (for Instagram also <code>instagram_basic</code>, <code>instagram_content_publish</code>). The token starts with <code>EAA</code>.</li>
        <li><b>Page ID</b>: Business settings → Pages → click your Page → the number shown (digits only).</li>
        <li><b>Instagram</b>: link an Instagram Business/Creator account to the Page. Leave the Instagram ID empty, the app finds it.</li>
      </ol>
    </Guide>
  ),
  "GitHub runner": (
    <Guide title="Optional: post with the computer off, run history, keys sync">
      <ol>
        <li>Repository: the GitHub repo that does the posting, written as <code>owner/name</code>.</li>
        <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">GitHub → Fine-grained token</a> → pick only that repository → permissions <b>Actions</b>, <b>Secrets</b> and <b>Variables</b>: <b>Read and write</b> → Generate. It starts with <code>github_pat_</code>.</li>
        <li>With it, <b>Post now</b> runs on GitHub (your computer can be off), and every key you save here is copied to GitHub automatically. Without it, Post now runs on this computer.</li>
      </ol>
    </Guide>
  ),
};

/* Admin → Settings help */
export const ADMIN_GUIDES: Record<string, React.ReactNode> = {
  "Support chatbot": (
    <Guide title="How to get a Claude API key">
      <ol>
        <li>Open <a href="https://platform.claude.com" target="_blank" rel="noreferrer">platform.claude.com</a> and sign in (separate from claude.ai).</li>
        <li><b>Billing</b>: add a little credit. Each chat answer costs a few paise to a rupee.</li>
        <li><b>API keys → Create key</b>. It starts with <code>sk-ant-</code>. Paste it below and Save.</li>
      </ol>
    </Guide>
  ),
  "Login with Google": (
    <Guide title="How to turn on “Continue with Google”">
      <ol>
        <li>In <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noreferrer">Google Cloud → Clients</a> → <b>Create client</b> → type <b>Web application</b>.</li>
        <li>Authorized redirect URI: <code>{typeof window !== "undefined" ? location.origin : ""}/api/auth/google/callback</code></li>
        <li>Copy the client ID and secret below. Users then see the Google button on the login page.</li>
      </ol>
    </Guide>
  ),
  "Login with GitHub": (
    <Guide title="How to turn on “Continue with GitHub”">
      <ol>
        <li>Open <a href="https://github.com/settings/applications/new" target="_blank" rel="noreferrer">GitHub → New OAuth App</a>.</li>
        <li>Homepage URL: <code>{typeof window !== "undefined" ? location.origin : ""}</code> · Callback URL: <code>{typeof window !== "undefined" ? location.origin : ""}/api/auth/github/callback</code></li>
        <li>Register → copy the Client ID → <b>Generate a new client secret</b> → paste both below.</li>
      </ol>
    </Guide>
  ),
};
