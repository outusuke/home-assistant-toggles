# Home Assistant Toggles

Toggle your Home Assistant devices from GNOME Quick Settings (GNOME 45+).

## Install

    glib-compile-schemas schemas/
    mkdir -p ~/.local/share/gnome-shell/extensions
    ln -sfn "$PWD" ~/.local/share/gnome-shell/extensions/home-assistant-toggles@local

Log out and back in, then:

    gnome-extensions enable home-assistant-toggles@local

## Use

Open the settings with `gnome-extensions prefs home-assistant-toggles@local` or from the Extensions app. For Home Assistant, enter its address and a long-lived access token (stored in your keyring), press **Connect**, then add a device. Custom commands work too.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
