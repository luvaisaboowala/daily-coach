# Daily Coach: setup guide (about 15 minutes, all free)

You'll put the app on GitHub, a free website host. GitHub will also refresh the news five times a day by itself. You only do this once.

## 1. Create a free GitHub account
Go to github.com and sign up. If you want to keep it a surprise, use your own email.

## 2. Create the app's home
1. Click **+** (top right), then **New repository**.
2. Name: `daily-coach`. Choose **Public** (free hosting needs this; see "Privacy" below).
3. Click **Create repository**.

## 3. Upload the app files
1. On the new page, click **uploading an existing file**.
2. Unzip `daily-coach.zip` on your computer. Open the folder, select **everything inside it** (including the `data`, `icons` and `scripts` folders), and drag it onto the GitHub page.
3. Click **Commit changes**.

## 4. Add the automatic news updater
1. In your repository, click **Add file**, then **Create new file**.
2. In the file name box, type exactly: `.github/workflows/update.yml`
3. Open `update-workflow.yml` from the unzipped folder, copy everything in it, and paste it into the big box.
4. Click **Commit changes**.

## 5. Let the updater save news
1. Go to **Settings**, then **Actions** (left menu), then **General**.
2. Under **Workflow permissions**, choose **Read and write permissions**, then click **Save**.

## 6. Fetch the first news
1. Click the **Actions** tab. If asked, click the green button to enable workflows.
2. Click **Refresh daily brief** on the left, then **Run workflow**, then **Run workflow**.
3. Wait about a minute until you see a green tick.

## 7. Turn the app on
1. Go to **Settings**, then **Pages** (left menu).
2. Under **Branch**, choose `main` and `/ (root)`, then click **Save**.
3. After 1–2 minutes, the address appears at the top: `https://YOUR-USERNAME.github.io/daily-coach/`

## 8. Put it on his phone
Open that address on his phone, then:
- **iPhone:** in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** in Chrome, tap **⋮**, then **Install app** (or **Add to Home screen**).

The app gets its own icon. On first open, he can tap ⚙️ to add his name, workday start time and habits.

---

## Personalising the news (optional, anytime)
In GitHub, open `config.json` and click the ✏️ pencil to edit it:
- **focusTopics**: the personal news sections. Change `query` to his industry, for example `"textile exports India"`, `"real estate Pune"` or `"FMCG distribution"`. Change `title` to what the section should be called. You can add or remove sections.
- **markets**: the price tiles at the top. Symbols use Yahoo Finance codes, such as `RELIANCE.NS` for Reliance or `^NSEI` for Nifty.

Click **Commit changes**. The next refresh uses the new settings.

## Adding lessons or quiz questions
Edit `content.js` and copy any entry's format. New entries join the daily rotation automatically.

## Good to know
- **Cost:** nothing. GitHub Pages and Actions are free for public repositories.
- **Privacy:** the code and `config.json` are public. Anyone with the link could see the topics you chose. His plans, notes and habits never leave his phone; they're stored only on the device. He can make a backup from Settings.
- **Refresh times:** about 6 am, 9 am, 1 pm, 5 pm and 9 pm IST. GitHub sometimes runs them a little late.
- **If something stops:** open the **Actions** tab. A red ✗ means a refresh failed. The app keeps showing the last good news, and the next run usually fixes it.
- **Sources:** Google News, Economic Times, Yahoo Finance (market prices, unofficial and may occasionally fail) and Wikipedia.
