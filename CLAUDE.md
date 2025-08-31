# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Chrome extension called "Fitting Cloth AI" that enables users to virtually try on clothes from shopping websites using AI technology. The extension uses Google's Gemini AI API to generate images of users wearing selected clothing items.

## Project Structure

- **manifest.json**: Chrome extension manifest (v3) configuration
- **background.js**: Service worker handling context menu interactions and AI image generation
- **popup.html/js/css**: Extension popup interface with tabbed layout for settings and history
- **fitting-preview.html/js/css**: Preview page for virtual fitting before generation
- **vendor/generative-ai.js**: Google Generative AI SDK library

## Key Components

### Background Service Worker (background.js)
- Creates context menu item "AI로 입어보기" (Try on with AI) for images
- Opens fitting preview page instead of immediate generation
- Handles message passing between preview page and AI service
- Uses ES6 modules (`type: "module"` in manifest)

### Popup Interface (popup.html/js/css)
- **Settings Tab**: 
  - Collects and stores Gemini API key
  - Allows users to upload their photo for virtual fitting
- **History Tab**:
  - Displays recent fitting results (up to 50 items)
  - Grid view with thumbnails
  - Detail modal for viewing larger images
  - Download and delete functionality
- Stores data in Chrome local storage

### Fitting Preview Page (fitting-preview.html/js/css)
- Shows selected clothing image and user photo side by side
- Provides explicit "입어보기" (Try on) button for user control
- Displays loading state during AI generation
- Shows generated result with download option
- Handles error states gracefully
- Auto-saves results to history

## Workflow

1. User right-clicks on a clothing image on any shopping website
2. Selects "AI로 입어보기" from context menu
3. Preview popup opens showing the clothing and user's photo
4. User clicks "입어보기" button to initiate AI generation
5. Generated result is displayed and automatically saved to history
6. User can download the result or close the preview

## Development Commands

Since this is a vanilla JavaScript Chrome extension, there are no build or test commands. Development workflow:

1. Load unpacked extension in Chrome:
   - Navigate to `chrome://extensions/`
   - Enable "Developer mode"
   - Click "Load unpacked" and select this directory

2. Reload extension after changes:
   - Click the refresh icon on the extension card in `chrome://extensions/`

## API Integration

The extension uses Google's Gemini AI API with the `gemini-2.5-flash-image-preview` model. The API key must be configured through the extension popup before use.

## Chrome Extension Permissions

- `storage`: For saving API key and user image
- `contextMenus`: For right-click menu integration
- `scripting`: For injecting scripts to manipulate webpage images
- `<all_urls>`: Host permission for accessing images from any website