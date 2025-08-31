# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Chrome extension called "Fitting Cloth AI" that enables users to virtually try on clothes from shopping websites using AI technology. The extension uses Google's Gemini AI API to generate images of users wearing selected clothing items.

## Project Structure

- **manifest.json**: Chrome extension manifest (v3) configuration
- **background.js**: Service worker handling context menu interactions and AI image generation
- **popup.html/js/css**: Extension popup interface for API key and user image configuration
- **vendor/generative-ai.js**: Google Generative AI SDK library

## Key Components

### Background Service Worker (background.js)
- Creates context menu item "AI로 입어보기" (Try on with AI) for images
- Handles image generation using Gemini AI API
- Manages image replacement on target webpage
- Uses ES6 modules (`type: "module"` in manifest)

### Popup Interface
- Collects and stores Gemini API key
- Allows users to upload their photo for virtual fitting
- Stores data in Chrome local storage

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