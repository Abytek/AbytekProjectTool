
const path = require("path");
const fs = require("fs");

AMJS.Import("./Common");


APT.Extensions.AbytekEBT.CalculateCMakePassthroughFileName = function(ProjectInstance)
{
    return "CMakePassthrough-" + APT.Extensions.AbytekEBT.CalculateProjectSignature(ProjectInstance) + ".txt";
}
APT.Extensions.AbytekEBT.CalculateCMakePassthroughFile = function(EntryDirectory, ProjectInstance)
{
    return path.join(
        APT.Extensions.AbytekEBT.CalculateBuildDirectory(EntryDirectory),
        APT.Extensions.AbytekEBT.CalculateCMakePassthroughFileName(ProjectInstance)
    );
}
APT.Extensions.AbytekEBT.ApplyCMakePassthrough = function(Scope)
{
    APT.Log("APT", `Start applying cmake definitions for project: ${Scope.EntryDirectory}`);

    let ProjectInstance = Scope.Data.Get("AbytekEBT.ProjectInstance");
    let CMakeDefinitions = Scope.Data.Get("AbytekEBT.CMakePassthrough.Definitions");
    let CMakeCode = Scope.Data.Get("AbytekEBT.CMakePassthrough.Code");

    const File = APT.Extensions.AbytekEBT.CalculateCMakePassthroughFile(Scope.EntryDirectory, ProjectInstance);
    const Directory = path.dirname(File);
    if (!fs.existsSync(Directory))
    {
        fs.mkdirSync(Directory);
    }
    
    APT.Log("APT", `Use cmake definitions file: ${File}`);

    let FileContent = "";
    for (const CMakeDefinition of CMakeDefinitions)
    {
        FileContent += `Abytek_SetGlobal(${
            CMakeDefinition[0]
        } "${
            CMakeDefinition[1]
            .replaceAll("\\", "\\\\")
            .replaceAll("\"", "\\\"")
            .replaceAll("$", "\\$")
            .replaceAll("{", "\\{")
            .replaceAll("}", "\\}")
        }")\n`;
    }
    for (const CMakeCodeItem of CMakeCode)
    {
        FileContent += `${CMakeCodeItem}\n`;
    }
    APT.Common.SmartWriteFile(File, FileContent);
    APT.Log("APT", `Applied cmake definitions for project: ${Scope.EntryDirectory}`);
}