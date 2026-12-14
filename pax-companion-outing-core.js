(function(root,factory){
    if (typeof module==='object' && module.exports) {
        require('./airport-type-filter.js');
        module.exports=factory;
    } else root.GACompanionOuting=factory;
})(globalThis,function outing(selected,gs){
    const types=globalThis.gaAirportTypes;
    const ids=Array.isArray(selected)?selected:types.defaultIds;
    return {...(Number.isInteger(gs) && gs>=1 && gs<=999 ? {gs} : {}),categories:types.groups.map(group=>group.id).filter(id=>ids.includes(id))};
});
