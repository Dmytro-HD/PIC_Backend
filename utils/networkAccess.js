const canViewAllNetworks = user => user?.role === 'admin' || user?.canViewAllNetworks === true;

const networkScope = (user, field = '_id') => canViewAllNetworks(user)
    ? {} : { [field]: { $in: user?.networks || [] } };

const canViewNetwork = (user, id) => canViewAllNetworks(user) ||
    (user?.networks || []).some(networkId => String(networkId) === String(id));

module.exports = { canViewAllNetworks, networkScope, canViewNetwork };
