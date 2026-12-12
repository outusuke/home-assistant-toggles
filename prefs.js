import Adw from 'gi://Adw';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

import {validate} from './lib/config.js';
import {HomeAssistant} from './lib/ha.js';
import {lookupToken, storeToken} from './lib/secret.js';

const ICONS = [
    ['Plug', 'ac-adapter-symbolic'],
    ['Light', 'weather-clear-symbolic'],
    ['Power', 'system-shutdown-symbolic'],
    ['Sleep', 'weather-clear-night-symbolic'],
    ['Gear', 'system-run-symbolic'],
];

function iconButton(iconName, tooltip, onClick) {
    const button = new Gtk.Button({
        iconName, tooltipText: tooltip, valign: Gtk.Align.CENTER, cssClasses: ['flat'],
    });
    button.connect('clicked', onClick);
    return button;
}

export default class HomeAssistantTogglesPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        this._window = window;
        this._devices = [];
        this._rows = [];

        const page = new Adw.PreferencesPage();
        this._list = new Adw.PreferencesGroup({title: 'Your buttons'});
        page.add(this._list);
        page.add(this._connectionGroup());
        page.add(this._aboutGroup());
        window.add(page);

        this._settings = this.getSettings();
        this._buttons = this._settings.get_value('buttons').deepUnpack();
        this._list.headerSuffix = iconButton('list-add-symbolic', 'Add button',
            () => this._edit(-1));
        this._showButtons();
    }

    _toast(title) {
        this._window.add_toast(new Adw.Toast({title, useMarkup: false}));
    }

    _save() {
        this._settings.set_value('buttons', new GLib.Variant('aa{ss}', this._buttons));
        this._showButtons();
    }

    _showButtons() {
        this._rows.forEach(row => this._list.remove(row));
        this._list.description = this._buttons.length ? '' : 'Press + to add your first button';
        this._rows = this._buttons.map((button, i) => {
            const row = new Adw.ActionRow({
                title: button.title, subtitle: button.entity ?? button.on, useMarkup: false,
            });
            row.add_prefix(new Gtk.Image({iconName: button.icon}));
            row.add_suffix(iconButton('document-edit-symbolic', 'Edit', () => this._edit(i)));
            row.add_suffix(iconButton('user-trash-symbolic', 'Remove', () => this._remove(i)));
            this._list.add(row);
            return row;
        });
    }

    _remove(index) {
        const [removed] = this._buttons.splice(index, 1);
        this._save();
        const toast = new Adw.Toast({title: 'Button removed', buttonLabel: 'Undo'});
        toast.connect('button-clicked', () => {
            this._buttons.splice(index, 0, removed);
            this._save();
        });
        this._window.add_toast(toast);
    }

    _connectionGroup() {
        const group = new Adw.PreferencesGroup({
            title: 'Home Assistant',
            description: 'Get a token from your profile → Security → Long-lived access tokens',
        });
        const settings = this.getSettings();
        const url = new Adw.EntryRow({title: 'Address', text: settings.get_string('url')});
        const token = new Adw.PasswordEntryRow({title: 'Token'});

        const connect = async () => {
            try {
                this._devices = await new HomeAssistant(url.text, token.text).devices();
                await storeToken(token.text.trim());
                settings.set_string('url', url.text.trim());
                this._toast(`Connected: ${this._devices.length} devices found`);
            } catch (error) {
                this._toast(`Couldn’t connect: ${error.message}`);
            }
        };
        const button = new Gtk.Button({label: 'Connect', valign: Gtk.Align.CENTER});
        button.connect('clicked', connect);
        group.headerSuffix = button;
        group.add(url);
        group.add(token);
        lookupToken().then(saved => {
            token.text = saved;
            if (saved && url.text)
                connect();
        }).catch(error => this._toast(error.message));
        return group;
    }

    _aboutGroup() {
        const group = new Adw.PreferencesGroup();
        const row = new Adw.ActionRow({title: 'About', activatable: true});
        row.add_suffix(new Gtk.Image({iconName: 'go-next-symbolic'}));
        row.connect('activated', () => this._about());
        group.add(row);
        return group;
    }

    _about() {
        const {name, url} = this.metadata;
        const details = {
            applicationName: name,
            developerName: 'outusuke',
            version: this.metadata['version-name'],
            website: url,
            issueUrl: `${url}/issues`,
            licenseType: Gtk.License.GPL_3_0,
            copyright: '© 2026 outusuke',
        };
        // Adw.AboutDialog needs libadwaita 1.5; GNOME 45 only has AboutWindow.
        if (Adw.AboutDialog) {
            new Adw.AboutDialog(details).present(this._window);
        } else {
            new Adw.AboutWindow({...details, transientFor: this._window, modal: true}).present();
        }
    }

    _edit(index) {
        const old = this._buttons[index] ?? {};
        const group = new Adw.PreferencesGroup();
        const combo = (title, names, selected) => {
            const row = new Adw.ComboRow({title, model: Gtk.StringList.new(names)});
            row.selected = Math.max(selected, 0);
            group.add(row);
            return row;
        };
        const entry = (title, text) => {
            const row = new Adw.EntryRow({title, text: text ?? ''});
            group.add(row);
            return row;
        };

        const devices = [...this._devices];
        if (old.entity && !devices.some(d => d.entity === old.entity))
            devices.push({entity: old.entity, name: old.entity});

        const type = combo('Type', ['Home Assistant device', 'Command'], old.on ? 1 : 0);
        const name = entry('Name', old.title);
        const device = combo('Device', devices.map(d => d.name),
            devices.findIndex(d => d.entity === old.entity));
        const on = entry('Command to run (or turn on)', old.on);
        const off = entry('Turn off command (optional)', old.off);
        const status = entry('Is-on check command (optional)', old.status);
        const icons = ICONS.map(([, id]) => id);
        if (old.icon && !icons.includes(old.icon))
            icons.push(old.icon);
        const icon = combo('Icon', icons.map(id => ICONS.find(i => i[1] === id)?.[0] ?? id),
            icons.indexOf(old.icon));

        const sync = () => {
            const isDevice = type.selected === 0;
            device.visible = isDevice;
            device.subtitle = devices.length ? '' : 'Connect to Home Assistant first';
            [on, off, status].forEach(row => (row.visible = !isDevice));
        };
        type.connect('notify::selected', sync);
        sync();

        const save = new Gtk.Button({label: 'Save', cssClasses: ['suggested-action']});
        save.connect('clicked', () => {
            const chosen = devices[device.selected];
            const button = type.selected === 0
                ? {title: name.text.trim() || chosen?.name, entity: chosen?.entity}
                : {title: name.text.trim(), on: on.text.trim(),
                    off: off.text.trim(), status: status.text.trim()};
            button.icon = icons[icon.selected];
            try {
                const valid = validate(button);
                this._buttons.splice(index < 0 ? this._buttons.length : index, 1, valid);
                this._save();
                this._window.pop_subpage();
            } catch (error) {
                this._toast(error.message);
            }
        });

        const header = new Adw.HeaderBar();
        header.pack_end(save);
        const page = new Adw.PreferencesPage();
        page.add(group);
        const view = new Adw.ToolbarView({content: page});
        view.add_top_bar(header);
        this._window.push_subpage(new Adw.NavigationPage({
            title: index < 0 ? 'New button' : 'Edit button', child: view,
        }));
    }
}
