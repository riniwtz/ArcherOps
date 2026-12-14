<img src="public/icon.png" width="88" height="88" alt="ArcherOps logo">

# ArcherOps

ArcherOps is a WXT browser extension for concurrent course scraping from ArchersHub.

## Table of Contents

- [About the Project](#about-the-project)
- [Getting Started](#getting-started)
- [Usage](#usage)
- [License](#license)
- [Acknowledgments](#acknowledgments)

## About the Project

ArcherOps extracts course details for a selected academic session using your signed-in ArchersHub browser session. It runs requests concurrently, reports progress and errors, and saves extraction results and logs in the extension.

### Built With

- [WXT](https://wxt.dev/)
- [React](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)

## Getting Started

### Prerequisites

- Bun
- Node.js 22.12 or later
- Chrome or Firefox
- An ArchersHub account

### Installation

From the ArcherOps repository root, install dependencies and build the Chrome extension.

```sh
bun install --frozen-lockfile
bun run build
```

In Chrome, open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**. Select `.output/chrome-mv3`.

For Firefox, run `bun run build:firefox`. Open `about:debugging#/runtime/this-firefox`, choose **Load Temporary Add-on**, and select `manifest.json` in `.output/firefox-mv2`.

## Usage

1. Sign in to ArchersHub in the browser where ArcherOps is installed.
2. Open ArcherOps and select an academic session in **Extraction**. Use **Refresh course lists** to fetch the latest sessions and courses.
3. Enter one seven-character course code per line, or use **Import JSON** with a JSON array of course codes. Letters, digits, and internal dashes are supported. Use **Export as JSON** to save an importable copy. Set **Concurrent requests** from 1 to 12.
4. Choose **Extract Courses** and confirm. You can close the popup while the background job runs. Reopen it to check progress or stop the run. Use **Reset** to clear the displayed status and start with a clean view.
5. Open **Logs** to search and filter the current run by status or date and time. **Save all logs** downloads the complete log for that run, including messages hidden by filters or **Clear logs**.
6. Open **Results** to search and filter saved runs. Drag the divider to resize the list or use **Collapse list** and **Expand list** to hide and show it. Select a run and use **Grid**, **List**, or **Table** under **Successful courses**. Use **Format data**, search, schedule filters, or **Full view** to explore saved details. **View JSON** includes line wrapping and a font-size slider. Confirm **Save JSON** or **Save logs** to download a file.

Use **Help** in the popup for a walkthrough. ArcherOps remembers your active tab, selected result, each result’s detail tab, and your searches and filters.

## License

Distributed under the MIT License. See [LICENSE](LICENSE).

## Acknowledgments

README structure adapted from [Best-README-Template](https://github.com/othneildrew/Best-README-Template).
