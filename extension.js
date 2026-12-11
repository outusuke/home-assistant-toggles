import Gio from 'gi://Gio';
import GObject from 'gi://GObject';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {QuickToggle, SystemIndicator} from 'resource:///org/gnome/shell/ui/quickSettings.js';

import {succeeds} from './lib/command.js';
import {HomeAssistant} from './lib/ha.js';
import {lookupToken} from './lib/secret.js';

const ActionButton = GObject.registerClass(
class ActionButton extends QuickToggle {
    _init(button, actions) {
        super._init({title: button.title, iconName: button.icon});

        this._actions = actions;
        this._busy = false;
        this._cancellable = new Gio.Cancellable();
        this.connect('clicked', () => this._press());
        this.connect('destroy', () => this._cancellable.cancel());
    }

    async refresh() {
        const {read} = this._actions;
        if (read)
            await this._guard(async () => this._show(await read(this._cancellable)));
    }

    async _press() {
        const {toggle, write} = this._actions;
        const turnOn = !toggle || !this.checked;
        await this._guard(async () => {
            this.subtitle = 'Working…';
            await write(turnOn, this._cancellable);
            if (toggle)
                this._show(turnOn);
            else
                this.subtitle = null;
        }, true);
    }

    _show(active) {
        this.checked = active;
        this.subtitle = active ? 'On' : 'Off';
    }

    async _guard(task, notify = false) {
        if (this._busy)
            return;
        this._busy = true;
        try {
            await task();
        } catch (error) {
            // cancelled means the button is already destroyed, so leave it alone
            if (this._cancellable.is_cancelled())
                return;
            this.subtitle = 'Unavailable';
            if (notify)
                Main.notify(this.title, error.message);
        }
        this._busy = false;
    }
});

export default class HomeAssistantTogglesExtension extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._settings.connectObject('changed', () => {
            this._clear();
            this._build();
        }, this);
        Main.panel.statusArea.quickSettings.menu.connectObject(
            'open-state-changed', (_menu, open) => {
                if (open)
                    this._refresh();
            }, this);
        this._build();
    }

    disable() {
        Main.panel.statusArea.quickSettings.menu.disconnectObject(this);
        this._settings.disconnectObject(this);
        this._clear();
        this._settings = null;
    }

    _build() {
        this._buttons = this._settings.get_value('buttons').deepUnpack()
            .map(button => new ActionButton(button, this._actions(button)));

        this._indicator = new SystemIndicator();
        this._indicator.quickSettingsItems.push(...this._buttons);
        Main.panel.statusArea.quickSettings.addExternalIndicator(this._indicator);
        this._refresh();
    }

    _actions({entity, on, off, status}) {
        if (entity) {
            const url = this._settings.get_string('url');
            const connect = async c => new HomeAssistant(url, await lookupToken(c));
            return {
                toggle: true,
                read: async c => (await connect(c)).isOn(entity, c),
                write: async (active, c) => (await connect(c)).turn(entity, active, c),
            };
        }
        return {
            toggle: Boolean(off),
            read: status ? c => succeeds(status, c) : null,
            write: async (active, c) => {
                if (!await succeeds(active ? on : off, c))
                    throw new Error('Command failed');
            },
        };
    }

    _clear() {
        this._indicator.quickSettingsItems.forEach(item => item.destroy());
        this._indicator.destroy();
        this._indicator = null;
        this._buttons = [];
    }

    _refresh() {
        this._buttons.forEach(button => button.refresh());
    }
}
