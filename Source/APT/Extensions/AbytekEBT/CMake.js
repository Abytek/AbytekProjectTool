
const path = require("path");
const fs = require("fs");

AMJS.Import("./Common");


APT.Extensions.AbytekEBT.CalculateCMakeFileName = function(ProjectInstance)
{
    return "CMake-" + APT.Extensions.AbytekEBT.CalculateProjectSignature(ProjectInstance) + ".txt";
}
APT.Extensions.AbytekEBT.CalculateCMakeFile = function(EntryDirectory, ProjectInstance)
{
    return path.join(
        APT.Extensions.AbytekEBT.CalculateBuildDirectory(EntryDirectory),
        APT.Extensions.AbytekEBT.CalculateCMakeFileName(ProjectInstance)
    );
}
APT.Extensions.AbytekEBT.InitCMake = function(Scope)
{
    const ProjectInstance = Scope.Data.Get("AbytekEBT.ProjectInstance");
    let PlatformTags = APT.Common.ParsePlatformTags(ProjectInstance.Platform);

    let SupportsLowLevelConfigure = false;
    if (PlatformTags.includes(APT.Common.E_PlatformTag.WINDOWS))
    {
        SupportsLowLevelConfigure = true;
    }
    else if (PlatformTags.includes(APT.Common.E_PlatformTag.ANDROID))
    {
        SupportsLowLevelConfigure = false;
    }
    else 
    {
        throw new Error(`Not supported platform: ${ProjectInstance.Platform}`);
    }
    Scope.Data.Set(
        "AbytekEBT.CMake.SupportsLowLevelConfigure",
        SupportsLowLevelConfigure
    );

    Scope.Data.GetOrAdd("AbytekEBT.CMake.Definitions", []);
    Scope.Data.GetOrAdd("AbytekEBT.CMake.Code", []);

    // Low-level setup cmake configure options
    // Element type: (Scope, CMakeInstance, CMakeBuildDirectory, ref Options) => void;
    Scope.Data.GetOrAdd("AbytekEBT.CMake.LowLevelConfigure", []); 
}
APT.Extensions.AbytekEBT.ApplyCMake = function(Scope)
{
    APT.Log("APT", `Start applying cmake passthrough for project: ${Scope.EntryDirectory}`);

    let ProjectInstance = Scope.Data.Get("AbytekEBT.ProjectInstance");
    let CMakeDefinitions = Scope.Data.Get("AbytekEBT.CMake.Definitions");
    let CMakeCode = Scope.Data.Get("AbytekEBT.CMake.Code");

    const File = APT.Extensions.AbytekEBT.CalculateCMakeFile(Scope.EntryDirectory, ProjectInstance);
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
    APT.Log("APT", `Applied cmake passthrough for project: ${Scope.EntryDirectory}`);
}