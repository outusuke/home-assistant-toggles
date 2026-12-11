import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';

const DOMAINS = ['switch', 'light', 'fan', 'input_boolean'];

export class HomeAssistant {
    constructor(url, token) {
        this._base = url.trim().replace(/\/+$/, '');
        this._token = token.trim();
        this._session = new Soup.Session({timeout: 10});
    }

    async devices(cancellable = null) {
        const states = await this._request('GET', 'states', null, cancellable);
        return states
            .filter(s => DOMAINS.includes(s.entity_id.split('.')[0]))
            .map(s => ({entity: s.entity_id, name: s.attributes?.friendly_name ?? s.entity_id}))
            .sort((a, b) => a.name.localeCompare(b.name));
    }

    async isOn(entity, cancellable = null) {
        const {state} = await this._request('GET', `states/${entity}`, null, cancellable);
        if (state === 'unavailable')
            throw new Error('device is unavailable');
        return state === 'on';
    }

    async turn(entity, on, cancellable = null) {
        // the generic service works for switches, lights and fans alike
        await this._request('POST', `services/homeassistant/turn_${on ? 'on' : 'off'}`,
            {entity_id: entity}, cancellable);
    }

    async _request(method, path, body, cancellable) {
        const message = Soup.Message.new(method, `${this._base}/api/${path}`);
        if (!message)
            throw new Error('invalid address');
        message.request_headers.append('Authorization', `Bearer ${this._token}`);
        if (body) {
            message.set_request_body_from_bytes('application/json',
                new GLib.Bytes(new TextEncoder().encode(JSON.stringify(body))));
        }

        const bytes = await new Promise((resolve, reject) => {
            this._session.send_and_read_async(message, GLib.PRIORITY_DEFAULT, cancellable,
                (session, result) => {
                    try {
                        resolve(session.send_and_read_finish(result));
                    } catch (error) {
                        reject(error);
                    }
                });
        });
        if (message.get_status() === Soup.Status.UNAUTHORIZED)
            throw new Error('token rejected');
        if (message.get_status() !== Soup.Status.OK)
            throw new Error(`server answered ${message.get_status()}`);
        return JSON.parse(new TextDecoder().decode(bytes.get_data()));
    }
}
