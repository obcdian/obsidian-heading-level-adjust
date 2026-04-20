import { App, Editor, Modal, Notice, Plugin, Setting } from 'obsidian';

export default class HeadingLevelAdjust extends Plugin {
  async onload() {
    console.log('loading Heading Level Adjust plugin');

    // Command: Increase Heading Level (+1)
    this.addCommand({
      id: 'increase-heading-level',
      name: 'Increase heading level (+1)',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: '=' }],
      editorCallback: (editor: Editor) => {
        this.adjustHeadingLevel(editor, 1);
      },
    });

    // Command: Decrease Heading Level (-1)
    this.addCommand({
      id: 'decrease-heading-level',
      name: 'Decrease heading level (-1)',
      hotkeys: [{ modifiers: ['Mod', 'Shift'], key: '-' }],
      editorCallback: (editor: Editor) => {
        this.adjustHeadingLevel(editor, -1);
      },
    });

    // Command: Increase Heading Level and Clean
    this.addCommand({
      id: 'increase-heading-level-and-clean',
      name: 'Increase heading level (+1) and clean',
      editorCallback: (editor: Editor) => {
        const success = this.adjustHeadingLevel(editor, 1);
        if (success) {
          this.cleanMarkdown(editor);
        }
      },
    });

    // Command: Decrease Heading Level and Clean
    this.addCommand({
      id: 'decrease-heading-level-and-clean',
      name: 'Decrease heading level (-1) and clean',
      editorCallback: (editor: Editor) => {
        const success = this.adjustHeadingLevel(editor, -1);
        if (success) {
          this.cleanMarkdown(editor);
        }
      },
    });

    // Command: Custom Heading Level Adjust (Ask for delta)
    this.addCommand({
      id: 'custom-heading-level-adjust',
      name: 'Adjust heading level (custom delta)',
      editorCallback: (editor: Editor) => {
        new DeltaModal(this.app, (delta) => {
          this.adjustHeadingLevel(editor, delta);
        }).open();
      },
    });

    // Command: Clean Markdown (Lines and redundant empty lines)
    this.addCommand({
      id: 'clean-markdown',
      name: 'Clean',
      editorCallback: (editor: Editor) => {
        this.cleanMarkdown(editor);
      },
    });
  }

  async onunload() {
    console.log('unloading Heading Level Adjust plugin');
  }

  /**
   * Adjusts the heading level of the selected text or the entire document.
   * Returns true if adjustment was successful.
   */
  private adjustHeadingLevel(editor: Editor, delta: number): boolean {
    const selection = editor.getSelection();
    const hasSelection = selection.length > 0;
    
    // If no selection, we'll process the entire document
    const textToProcess = hasSelection ? selection : editor.getValue();
    const lines = textToProcess.split('\n');
    
    // Check for level boundaries (safety check)
    for (const line of lines) {
      const match = line.match(/^(\s*)(#+)(\s+)/);
      if (match) {
        const currentLevel = match[2].length;
        if (delta < 0 && currentLevel + delta < 1) {
          new Notice("Operation cancelled: Some headings would fall below level 1 (#).");
          return false;
        }
        if (delta > 0 && currentLevel + delta > 6) {
          new Notice("Operation cancelled: Some headings would exceed level 6 (######).");
          return false;
        }
      }
    }

    const adjustedLines = lines.map(line => {
      // Regex for matching markdown headings: optional spaces, hashes, spaces
      // Added a lookahead to ensure hashes are followed by space or end of line to avoid matching #word
      const headingMatch = line.match(/^(\s*)(#+)(\s+)(.*)$/);
      
      if (headingMatch) {
        const leadingSpaces = headingMatch[1];
        const currentHashes = headingMatch[2];
        const trailingSpacesAfterHashes = headingMatch[3];
        const content = headingMatch[4];
        
        const currentLevel = currentHashes.length;
        const newLevel = Math.max(1, Math.min(6, currentLevel + delta));
        
        return `${leadingSpaces}${'#'.repeat(newLevel)}${trailingSpacesAfterHashes}${content}`;
      }
      return line;
    });

    const resultText = adjustedLines.join('\n');
    
    if (hasSelection) {
      editor.replaceSelection(resultText);
    } else {
      editor.setValue(resultText);
    }
    return true;
  }

  /**
   * Cleans selected Markdown text or the entire document.
   * Ported from markh.py:clean_markdown
   */
  private cleanMarkdown(editor: Editor) {
    const selection = editor.getSelection();
    const isFullDoc = selection.length === 0;
    const textToProcess = isFullDoc ? editor.getValue() : selection;
    
    const lines = textToProcess.split('\n');
    const hrPattern = /^\s{0,3}([-*_]{3,})\s*$/;
    
    const cleanedLines: string[] = [];
    let prevWasEmpty = false;

    for (const line of lines) {
      const stripped = line.trim();

      // Skip dividers
      if (hrPattern.test(line)) {
        continue;
      }

      // Handle empty line compression
      if (!stripped) {
        if (!prevWasEmpty) {
          cleanedLines.push('');
          prevWasEmpty = true;
        }
        continue;
      }

      cleanedLines.push(line);
      prevWasEmpty = false;
    }

    // Join and trim leading/trailing empty lines
    let result = cleanedLines.join('\n').trim();
    if (result.length > 0) result += '\n';

    if (isFullDoc) {
      editor.setValue(result);
    } else {
      editor.replaceSelection(result);
    }
    
    new Notice("Markdown cleaned.");
  }
}

class DeltaModal extends Modal {
  result: string = "";
  onSubmit: (delta: number) => void;

  constructor(app: App, onSubmit: (delta: number) => void) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen() {
    const { contentEl } = this;

    contentEl.createEl("h2", { text: "Adjust Heading Level" });

    new Setting(contentEl)
      .setName("Delta (e.g., -1 to decrease, 2 to increase)")
      .addText((text) =>
        text.onChange((value) => {
          this.result = value;
        })
      );

    new Setting(contentEl)
      .addButton((btn) =>
        btn
          .setButtonText("Submit")
          .setCta()
          .onClick(() => {
            const delta = parseInt(this.result);
            if (isNaN(delta)) {
              new Notice("Please enter a valid number.");
              return;
            }
            this.close();
            this.onSubmit(delta);
          })
      );
  }

  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
}
