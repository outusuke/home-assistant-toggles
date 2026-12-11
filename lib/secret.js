import Secret from 'gi://Secret';

const SCHEMA = new Secret.Schema('org.gnome.shell.extensions.home-assistant-toggles',
    Secret.SchemaFlags.NONE, {service: Secret.SchemaAttributeType.STRING});
const ATTRIBUTES = {service: 'home-assistant'};

export function lookupToken(cancellable = null) {
    return new Promise((resolve, reject) => {
        Secret.password_lookup(SCHEMA, ATTRIBUTES, cancellable, (_source, result) => {
            try {
                resolve(Secret.password_lookup_finish(result) ?? '');
            } catch (error) {
                reject(error);
            }
        });
    });
}

export function storeToken(token) {
    return new Promise((resolve, reject) => {
        Secret.password_store(SCHEMA, ATTRIBUTES, Secret.COLLECTION_DEFAULT,
            'Home Assistant Toggles: token', token, null, (_source, result) => {
                try {
                    resolve(Secret.password_store_finish(result));
                } catch (error) {
                    reject(error);
                }
            });
    });
}
