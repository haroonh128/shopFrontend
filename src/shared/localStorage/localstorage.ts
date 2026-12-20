export const setItem = (key: string, value: string) => {
    localStorage.setItem(key, value);
}

export const getItem = (key: string) => {
    return localStorage.getItem(key);
}

export const removeItem = (key: string) => {
    localStorage.removeItem(key);
}

export const setItemAsObject = (key: string, value: unknown) => {
    localStorage.setItem(key, JSON.stringify(value));
}