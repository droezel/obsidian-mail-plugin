# Obsidian Mail Plugin

Export your Obsidian notes as HTML emails. This plugin converts your current note to HTML and opens it in your default email client as a draft.

![Version](https://img.shields.io/badge/version-1.0.0-blue)
![Obsidian](https://img.shields.io/badge/obsidian-0.15.0+-purple)

## Features

- **📧 One-Click Export**: Click the sidebar button or use command palette to export notes
- **🎨 Markdown to HTML**: Converts your notes using Obsidian's native renderer
- **🖼️ Image Embedding**: Automatically embeds images as base64 data URIs
- **✉️ Email Draft Creation**: Opens as a draft/compose window in your email client (works best with Outlook)
- **⚙️ Customizable Settings**: Configure default sender and frontmatter inclusion
- **💅 Styled Output**: Professional HTML styling for email compatibility

## Installation

### Method 1: Manual Installation (Recommended)

1. Download the latest release files:
   - Go to the [Releases page](https://github.com/droezel/obsidian-mail-plugin/releases)
   - Download `main.js`, `manifest.json`, and `styles.css`

2. Create the plugin folder:
   - Navigate to your vault's `.obsidian/plugins/` directory
   - Create a new folder called `obsidian-mail-plugin`

3. Install the files:
   - Copy the downloaded `main.js`, `manifest.json`, and `styles.css` into the `obsidian-mail-plugin` folder
   - Your folder structure should look like:
     ```
     YourVault/
     └── .obsidian/
         └── plugins/
             └── obsidian-mail-plugin/
                 ├── main.js
                 ├── manifest.json
                 └── styles.css
     ```

4. Enable the plugin:
   - Restart Obsidian or refresh plugins
   - Go to Settings → Community plugins
   - Find "Mail Plugin" and toggle it on

### Method 2: Build from Source

If you want to build the plugin yourself:

```bash
# 1. Clone the repository into your vault's plugins folder
cd /path/to/your/vault/.obsidian/plugins/
git clone https://github.com/droezel/obsidian-mail-plugin.git
cd obsidian-mail-plugin

# 2. Install dependencies
npm install

# 3. Build the plugin
npm run build

# 4. Restart Obsidian and enable the plugin in Settings
```

### Development Setup

For plugin development:

```bash
# Clone the repository
git clone https://github.com/droezel/obsidian-mail-plugin.git
cd obsidian-mail-plugin

# Install dependencies
npm install

# Start development mode (auto-rebuild on changes)
npm run dev

# Build for production
npm run build
```

## Usage

There are two ways to export a note to email:

### 1. Using the Sidebar Button
- Click the **mail icon** in the left sidebar
- The current note will be exported to email immediately

### 2. Using the Command Palette
- Open the command palette (Cmd/Ctrl+P)
- Search for **"Export note to email"**
- Press Enter

Your default email client will open with the note content converted to HTML as a draft email.

## Settings

Access settings through Settings → Mail Plugin

- **Default From Address**: Set a default sender email address
- **Include Frontmatter**: Choose whether to include YAML frontmatter in the email

## How It Works

1. **Content Extraction**: Reads the current active note
2. **Markdown Rendering**: Uses Obsidian's `MarkdownRenderer` to convert markdown to HTML
3. **Image Processing**: Converts local images to base64 data URIs for embedding
4. **EML Creation**: Creates an RFC 822 compliant EML file with `X-Unsent: 1` header
5. **Email Client Launch**: Opens the EML file with your system's default email client

## Supported Features

- Headers (H1-H6)
- Bold, italic, strikethrough
- Lists (ordered and unordered)
- Code blocks and inline code
- Images (embedded as base64)
- Blockquotes
- Tables
- Links (external)

## Limitations

- **Internal Links**: Obsidian internal links are not converted
- **Dataview/Templater**: Dynamic content is not expanded
- **Email Client Compatibility**: The `X-Unsent: 1` header works best with Microsoft Outlook. Thunderbird may open the email as read-only instead of a draft.
- **Image Size**: Large images will significantly increase the EML file size
- **Windows/Desktop Only**: This plugin requires desktop features and is marked as `isDesktopOnly`

## Troubleshooting

### Email opens as read-only instead of draft

This is a known limitation with some email clients (e.g., Thunderbird). The plugin uses the `X-Unsent: 1` header which is respected by Outlook but not all email clients.

### Images not showing

Make sure:
- Images are stored locally in your vault
- Image paths are correct relative to your note
- Supported image formats: PNG, JPG, JPEG, GIF, SVG, WebP

### Build fails with esbuild error

Try:
1. Delete `node_modules` folder and `package-lock.json`
2. Run `npm install` again
3. If the error persists, check that your Node.js version is v16 or higher

## Technical Details

- Uses Obsidian's `MarkdownRenderer` API for accurate markdown conversion
- Creates EML files using the `eml-format` package
- Uses Electron's `shell.openPath()` to launch the default email client
- Embeds images as base64 data URIs to ensure they display correctly in emails

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

MIT

## Author

Created by **Dries Verbruggen**

## Credits

- Inspired by [obsidian-copy-as-html](https://github.com/mvdkwast/obsidian-copy-as-html) for markdown rendering approach
- Built with Obsidian's native API and Electron

## Support

If you encounter any issues or have feature requests, please [open an issue](https://github.com/droezel/obsidian-mail-plugin/issues).

## Changelog

### Version 1.0.0
- Initial release
- Export notes to HTML email
- Sidebar button for quick access
- Image embedding support
- Customizable settings for sender and frontmatter
